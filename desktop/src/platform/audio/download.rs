//! Plays a track from a server while it is still arriving.

mod remote;
mod window;

use std::io::{self, Read, Seek, SeekFrom};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use symphonia::core::io::MediaSource;

use self::remote::{Connection, Refusal, Remote};
use self::window::{Progress, SharedWindow};
use super::PlaybackFailure;
use super::source::Signals;
use super::units::count;

/// How long to keep trying to reach a server that has not answered yet.
const FIRST_PATIENCE: Duration = Duration::from_secs(5);
/// How long to keep trying once a track is playing: a computer may be changing networks.
const PATIENCE: Duration = Duration::from_secs(30);
const FIRST_PAUSE: Duration = Duration::from_millis(250);
const LONGEST_PAUSE: Duration = Duration::from_secs(4);
/// A connection that opens this often at one place, and brings nothing, is at the end of a track
/// whose size the server only estimated.
const EMPTY_ANSWERS_AT_THE_END: u32 = 3;
const PIECE: usize = 32 * 1024;
/// How often a waiting reader looks whether it is still wanted.
const LOOK_UP: Duration = Duration::from_millis(50);

pub struct Download {
    shared: Arc<SharedWindow>,
    remote: Arc<Remote>,
    signals: Arc<Signals>,
    position: u64,
    length: Option<u64>,
    has_ranges: bool,
}

impl Download {
    /// Connects, which can take a while, and goes on downloading in the background.
    pub fn start(address: &str, signals: Arc<Signals>) -> Result<Self, PlaybackFailure> {
        let remote = Arc::new(Remote::new(address));
        let connection = connect(&remote, 0, FIRST_PATIENCE).map_err(|refusal| match refusal {
            Refusal::Retry => PlaybackFailure::Unreachable,
            Refusal::Final | Refusal::PastTheEnd => PlaybackFailure::Unplayable,
        })?;
        let download = Self {
            shared: Arc::new(SharedWindow::new()),
            remote,
            signals,
            position: 0,
            length: connection.length,
            has_ranges: connection.has_ranges,
        };
        download.fill(0, Some(connection)).map_err(|error| {
            log::error!("cannot start a download: {error}");
            PlaybackFailure::Unreachable
        })?;
        Ok(download)
    }

    fn fill(&self, run: u64, connection: Option<Connection>) -> io::Result<()> {
        let filler = Filler {
            shared: Arc::clone(&self.shared),
            remote: Arc::clone(&self.remote),
            run,
            position: self.position,
            length: self.length,
            empty_answers: 0,
        };
        thread::Builder::new()
            .name("musica download".to_owned())
            .spawn(move || filler.run(connection))
            .map(drop)
    }
}

impl Read for Download {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let mut window = self.shared.lock();
        loop {
            if self.signals.is_interrupted() {
                return Err(io::Error::other("no longer wanted"));
            }
            let length = window.read(buffer);
            if length > 0 || buffer.is_empty() {
                self.position += count(length);
                drop(window);
                self.shared.changed.notify_all();
                return Ok(length);
            }
            match window.progress {
                Progress::Complete => return Ok(0),
                Progress::Lost => {
                    self.signals
                        .is_unreachable
                        .store(true, std::sync::atomic::Ordering::Release);
                    return Err(io::ErrorKind::ConnectionAborted.into());
                }
                Progress::Loading => {}
            }
            let waited = self.shared.changed.wait_timeout(window, LOOK_UP);
            window = waited.unwrap_or_else(std::sync::PoisonError::into_inner).0;
        }
    }
}

impl Seek for Download {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let position = match to {
            SeekFrom::Start(position) => Some(position),
            SeekFrom::Current(distance) => self.position.checked_add_signed(distance),
            SeekFrom::End(distance) => self
                .length
                .and_then(|length| length.checked_add_signed(distance)),
        };
        let position = position.ok_or(io::ErrorKind::InvalidInput)?;
        self.position = position;
        let mut window = self.shared.lock();
        if !window.move_to(position) {
            let run = window.restart(position);
            drop(window);
            self.fill(run, None)?;
        }
        self.shared.changed.notify_all();
        Ok(position)
    }
}

impl MediaSource for Download {
    fn is_seekable(&self) -> bool {
        self.has_ranges && self.length.is_some()
    }

    fn byte_len(&self) -> Option<u64> {
        self.length
    }
}

impl Drop for Download {
    fn drop(&mut self) {
        self.shared.lock().restart(0);
        self.shared.changed.notify_all();
    }
}

fn connect(remote: &Remote, from: u64, patience: Duration) -> Result<Connection, Refusal> {
    let start = Instant::now();
    let mut pause = FIRST_PAUSE;
    loop {
        match remote.connect(from) {
            Err(Refusal::Retry) if start.elapsed() + pause < patience => {
                thread::sleep(pause);
                pause = (pause * 2).min(LONGEST_PAUSE);
            }
            answer => return answer,
        }
    }
}

/// Fills one run of the window, and connects again when the connection drops.
struct Filler {
    shared: Arc<SharedWindow>,
    remote: Arc<Remote>,
    run: u64,
    position: u64,
    length: Option<u64>,
    empty_answers: u32,
}

impl Filler {
    fn run(mut self, mut connection: Option<Connection>) {
        while self.shared.is_current(self.run) {
            let next = connection
                .take()
                .map_or_else(|| connect(&self.remote, self.position, PATIENCE), Ok);
            let end = match next {
                Ok(connection) => self.read(connection),
                Err(Refusal::PastTheEnd) => Some(Progress::Complete),
                Err(Refusal::Retry | Refusal::Final) => Some(Progress::Lost),
            };
            if let Some(end) = end {
                self.shared.set_progress(self.run, end);
                return;
            }
        }
    }

    /// Reads until the connection ends. Answers how the download ended, if it did.
    fn read(&mut self, mut connection: Connection) -> Option<Progress> {
        let start = self.position;
        let is_clean_end = match self.pass_on(connection.body.as_mut()) {
            Ok(()) => true,
            Err(error) => {
                log::debug!(
                    "lost the server while a track was arriving: {}",
                    error.kind()
                );
                false
            }
        };
        if !self.shared.is_current(self.run) {
            return None;
        }
        let is_everything = self
            .length
            .map_or(is_clean_end, |length| self.position >= length);
        self.empty_answers = if self.position == start {
            self.empty_answers + 1
        } else {
            0
        };
        let is_over = is_everything || self.empty_answers >= EMPTY_ANSWERS_AT_THE_END;
        if !is_over {
            thread::sleep(FIRST_PAUSE);
        }
        is_over.then_some(Progress::Complete)
    }

    /// Puts everything that arrives into the window, until the end or until it is not wanted.
    fn pass_on(&mut self, body: &mut dyn Read) -> io::Result<()> {
        let mut piece = vec![0; PIECE];
        loop {
            let length = body.read(&mut piece)?;
            let bytes = piece.get(..length).unwrap_or_default();
            if bytes.is_empty() || !self.shared.append(self.run, bytes) {
                return Ok(());
            }
            self.position += count(length);
        }
    }
}

#[cfg(test)]
mod tests;
