//! Opens and decodes one track on its own thread, a few seconds ahead of what is heard.

use std::collections::VecDeque;
use std::fs::File;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::{io, thread};

use symphonia::core::errors::Error;

use super::converter::Chunk;
use super::decoder::{Decoder, Reach, Sought};
use super::source::{self, Signals, Source};
use super::units::{count, locked, seconds_in};
use super::{AudioItem, PlaybackFailure};
use crate::platform::paths::file_path;

const SECONDS_AHEAD: f64 = 5.0;
/// Decoding goes on when only this much is left: seldom, and then for longer, costs less power.
const SECONDS_LEFT: f64 = 2.5;

/// How a track stopped giving sound.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum End {
    Complete,
    Failed(PlaybackFailure),
}

#[derive(Debug, PartialEq)]
pub enum Supply {
    Sound(Chunk),
    /// Nothing yet: the track is still being opened, or the network is slow.
    Waiting,
    Over(End),
}

pub struct Feed {
    shared: Arc<Shared>,
}

#[derive(Default)]
struct Shared {
    state: Mutex<FeedState>,
    changed: Condvar,
    signals: Arc<Signals>,
}

#[derive(Default)]
struct FeedState {
    chunks: VecDeque<Chunk>,
    duration: Option<f64>,
    /// A position in seconds that the decoding thread has to go to.
    wanted: Option<f64>,
    end: Option<End>,
    is_closed: bool,
}

impl Feed {
    pub fn open(item: &AudioItem, start_seconds: f64) -> Self {
        let shared = Arc::new(Shared::default());
        shared.lock().wanted = Some(start_seconds);
        let worker = Worker {
            shared: Arc::clone(&shared),
            address: item.uri.clone(),
            decoder: None,
            file: None,
        };
        if let Err(error) = spawn(worker) {
            log::error!("cannot start decoding: {error}");
            shared.lock().end = Some(End::Failed(PlaybackFailure::Unplayable));
        }
        Self { shared }
    }

    pub fn take(&self) -> Supply {
        let mut state = self.shared.lock();
        let chunk = state.chunks.pop_front();
        let end = state.end;
        let is_low = state.seconds_ready() < SECONDS_LEFT;
        drop(state);
        if is_low {
            self.shared.changed.notify_all();
        }
        match (chunk, end) {
            (Some(chunk), _) => Supply::Sound(chunk),
            (None, Some(end)) => Supply::Over(end),
            (None, None) => Supply::Waiting,
        }
    }

    /// Drops what was decoded and continues from another position, even after the end.
    pub fn seek(&self, seconds: f64) {
        let mut state = self.shared.lock();
        state.chunks.clear();
        state.end = None;
        state.wanted = Some(seconds);
        self.shared
            .signals
            .is_interrupted
            .store(true, Ordering::Release);
        drop(state);
        self.shared.changed.notify_all();
    }

    /// Seconds, once the track is open and if its file says so.
    pub fn duration(&self) -> Option<f64> {
        self.shared.lock().duration
    }

    /// Whether at least this many seconds are ready, or everything that is left.
    pub fn has_ready(&self, seconds: f64) -> bool {
        let state = self.shared.lock();
        state.end.is_some() || state.seconds_ready() >= seconds
    }
}

impl Drop for Feed {
    fn drop(&mut self) {
        self.shared.lock().is_closed = true;
        self.shared
            .signals
            .is_interrupted
            .store(true, Ordering::Release);
        self.shared.changed.notify_all();
    }
}

impl FeedState {
    fn seconds_ready(&self) -> f64 {
        self.chunks
            .iter()
            .map(|chunk| seconds_in(count(chunk.frames.len()), chunk.rate))
            .sum()
    }

    const fn is_interrupted(&self) -> bool {
        self.is_closed || self.wanted.is_some()
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, FeedState> {
        locked(&self.state)
    }

    fn wait<'state>(&self, state: MutexGuard<'state, FeedState>) -> MutexGuard<'state, FeedState> {
        self.changed
            .wait(state)
            .unwrap_or_else(PoisonError::into_inner)
    }

    /// The next position to play from, or `None` once the feed is closed.
    fn next_position(&self) -> Option<f64> {
        let mut state = self.lock();
        loop {
            if state.is_closed {
                return None;
            }
            if let Some(position) = state.wanted.take() {
                self.signals.is_interrupted.store(false, Ordering::Release);
                return Some(position);
            }
            state = self.wait(state);
        }
    }

    /// Hands over sound once there is room. Says whether to go on.
    fn push(&self, chunk: Chunk) -> bool {
        let mut state = self.lock();
        while !state.is_interrupted() && state.seconds_ready() >= SECONDS_AHEAD {
            state = self.wait(state);
        }
        let goes_on = !state.is_interrupted();
        if goes_on {
            state.chunks.push_back(chunk);
        }
        goes_on
    }

    fn finish(&self, end: End) {
        let mut state = self.lock();
        if state.wanted.is_none() {
            state.end = Some(end);
        }
    }
}

struct Worker {
    shared: Arc<Shared>,
    address: String,
    decoder: Option<Decoder>,
    /// A file on this computer stays open, so it can play again even after it was removed.
    file: Option<File>,
}

fn spawn(mut worker: Worker) -> io::Result<()> {
    let run = move || {
        while let Some(position) = worker.shared.next_position() {
            match worker.play_from(position) {
                Ok(()) => {}
                Err(failure) => {
                    worker.decoder = None;
                    worker.shared.finish(End::Failed(failure));
                }
            }
        }
    };
    thread::Builder::new()
        .name("musica decode".to_owned())
        .spawn(run)
        .map(drop)
}

impl Worker {
    /// Decodes until the end, or until another position is wanted.
    fn play_from(&mut self, position: f64) -> Result<(), PlaybackFailure> {
        let mut decoder = self.decoder_at(position)?;
        self.shared.lock().duration = decoder.duration();
        while let Some(chunk) = decoder.next_chunk().map_err(|error| self.failure(&error))? {
            if !self.shared.push(chunk) {
                self.decoder = Some(decoder);
                return Ok(());
            }
        }
        self.decoder = Some(decoder);
        self.shared.finish(End::Complete);
        Ok(())
    }

    fn decoder_at(&mut self, position: f64) -> Result<Decoder, PlaybackFailure> {
        if let Some(mut decoder) = self.decoder.take()
            && matches!(decoder.seek(position), Ok(Sought::Done))
        {
            return Ok(decoder);
        }
        self.shared
            .signals
            .is_unreachable
            .store(false, Ordering::Release);
        let (source, reach) = self.open_source()?;
        let mut decoder = Decoder::open(source, reach).map_err(|error| self.failure(&error))?;
        decoder
            .seek(position)
            .map_err(|error| self.failure(&error))?;
        Ok(decoder)
    }

    fn open_source(&mut self) -> Result<Source, PlaybackFailure> {
        let Some(path) = file_path(&self.address) else {
            return source::open_stream(&self.address, &self.shared.signals);
        };
        let opened = source::open_file(self.file.as_ref(), &path)?;
        self.file = opened.try_clone().ok();
        Ok((Box::new(opened), Reach::Local))
    }

    fn failure(&self, error: &Error) -> PlaybackFailure {
        if !self.shared.signals.is_interrupted() {
            log::warn!("cannot play a track: {error}");
        }
        let is_lost = self.shared.signals.is_unreachable();
        if is_lost {
            PlaybackFailure::Unreachable
        } else {
            PlaybackFailure::Unplayable
        }
    }
}

impl Drop for Worker {
    /// A broken file can make a decoder panic. The engine must not wait for it forever.
    fn drop(&mut self) {
        self.shared.finish(End::Failed(PlaybackFailure::Unplayable));
    }
}

#[cfg(test)]
mod tests;
