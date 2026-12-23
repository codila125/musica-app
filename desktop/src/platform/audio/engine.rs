//! Decides what is heard: takes sound from the current track and then the next one, passes it to
//! the sound card, and reports what happens.

mod deck;
mod player;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use rtrb::Producer;

use self::deck::Deck;
use super::converter::Converter;
use super::feed::{End, Supply};
use super::output::{NoOutput, Opened, Output, Speaker};
use super::renderer::{Link, write};
use super::units::{Frame, seconds_in};
use super::{AudioEvent, PlaybackFailure};

/// The player moves the position on by itself in between.
const POSITION_INTERVAL: Duration = Duration::from_secs(1);
/// Shorter gaps are not worth a spinner.
const BUFFERING_DELAY: Duration = Duration::from_millis(200);
/// Sound to collect after the network was too slow, so that it does not stop again at once.
const SECONDS_AFTER_STALL: f64 = 1.5;
/// How long to keep the sound card awake while nothing plays.
const REST_DELAY: Duration = Duration::from_secs(3);
/// A sound card that has not asked for sound in this time is gone, whatever it says.
const SILENT_CARD: Duration = Duration::from_secs(3);
const RETRY_INTERVAL: Duration = Duration::from_secs(1);
/// While sound is on its way to the listener, the engine waits for it.
const HURRIED_INTERVAL: Duration = Duration::from_millis(15);
/// With the ring buffer full: well within the second of sound it holds. Each look costs power.
const STEADY_INTERVAL: Duration = Duration::from_millis(250);
/// While a track is paused, only a lost sound card or a failed track can happen.
const PAUSED_INTERVAL: Duration = Duration::from_secs(1);

pub type OnEvent = Box<dyn Fn(AudioEvent)>;

/// An open sound card and the way to it.
struct Line {
    output: Box<dyn Output>,
    ring: Producer<Frame>,
    rate: u32,
    is_lost: Arc<AtomicBool>,
    is_awake: bool,
    /// Some sound cards on Linux cannot be paused.
    can_rest: bool,
    /// The last callback number seen, and when it changed.
    callbacks: (u64, Instant),
}

pub struct Engine {
    speaker: Box<dyn Speaker>,
    on_event: OnEvent,
    link: Arc<Link>,
    line: Option<Line>,
    /// The track that is heard, and what follows it.
    current: Option<Deck>,
    next: Option<Deck>,
    converter: Converter,
    /// Converted sound that did not fit into the ring buffer yet.
    pending: Vec<Frame>,
    is_playing: bool,
    is_buffering: bool,
    starved_since: Option<Instant>,
    idle_since: Option<Instant>,
    last_position: Option<Instant>,
    last_attempt: Option<Instant>,
}

impl Engine {
    pub fn new(speaker: Box<dyn Speaker>, on_event: OnEvent) -> Self {
        Self {
            speaker,
            on_event,
            link: Arc::new(Link::new()),
            line: None,
            current: None,
            next: None,
            converter: Converter::new(1),
            pending: Vec::new(),
            is_playing: false,
            is_buffering: false,
            starved_since: None,
            idle_since: None,
            last_position: None,
            last_attempt: None,
        }
    }

    /// Moves everything along. Called again after `next_look`.
    pub fn tick(&mut self) {
        self.keep_line_open();
        self.fill();
        self.follow_playback();
        self.report_buffering();
        self.report_position();
        self.rest();
    }

    /// How long the engine can be left alone, or `None` while only the listener can change
    /// anything.
    pub fn next_look(&self) -> Option<Duration> {
        if !self.is_busy() {
            return self.current.is_some().then_some(PAUSED_INTERVAL);
        }
        if !self.is_steady() {
            return Some(HURRIED_INTERVAL);
        }
        let until_change = self.until_change().unwrap_or(STEADY_INTERVAL);
        Some(until_change.clamp(HURRIED_INTERVAL, STEADY_INTERVAL))
    }

    /// Whether all the sound there is room for is on its way, or none is wanted.
    fn is_steady(&self) -> bool {
        let is_filled = !self.pending.is_empty() || self.link.is_complete.load(Ordering::Acquire);
        let is_heard = is_filled && !self.link.is_starved();
        !self.link.is_clearing() && (is_heard || !self.is_playing)
    }

    /// Time until the next track begins or the last sound ends, once that is known.
    fn until_change(&self) -> Option<Duration> {
        let rate = self.line.as_ref()?.rate;
        let is_complete = self.link.is_complete.load(Ordering::Acquire);
        let next_start = self.next.as_ref().and_then(|next| next.start);
        let change = next_start.or_else(|| is_complete.then(|| self.converter.end()))?;
        let frames = change.saturating_sub(self.link.played());
        Some(Duration::from_secs_f64(seconds_in(frames, rate)))
    }

    /// Whether time matters: something is heard, about to be, or still winding down.
    fn is_busy(&self) -> bool {
        let is_awake = self.line.as_ref().is_some_and(|line| line.is_awake);
        is_awake || (self.is_playing && self.current.is_some())
    }

    fn keep_line_open(&mut self) {
        let callbacks = self.link.callbacks();
        if self
            .line
            .as_mut()
            .is_some_and(|line| line.is_lost(callbacks))
        {
            log::info!("the sound card is gone, looking for another");
            // What it had not played yet has to be decoded again.
            let position = self.position();
            self.line = None;
            self.last_attempt = None;
            self.rewind(position);
        }
        let is_waiting = self
            .last_attempt
            .is_some_and(|last| last.elapsed() < RETRY_INTERVAL);
        if self.line.is_some() || self.current.is_none() || is_waiting {
            return;
        }
        self.last_attempt = Some(Instant::now());
        match Line::open(self.speaker.as_ref(), &self.link) {
            Ok(line) => {
                self.converter = Converter::new(line.rate);
                self.line = Some(line);
            }
            Err(error) => log::warn!("cannot open a sound card: {error}"),
        }
    }

    /// Passes decoded sound on until the ring buffer is full.
    fn fill(&mut self) {
        if self.link.is_clearing() {
            return;
        }
        while let Some(line) = &mut self.line {
            let written = write(&mut line.ring, &self.pending);
            self.pending.drain(..written);
            if !self.pending.is_empty() || !self.take_sound() {
                return;
            }
        }
    }

    /// Converts one more piece. Says whether there may be more.
    fn take_sound(&mut self) -> bool {
        let deck = match (&mut self.current, &mut self.next) {
            (Some(current), _) if !current.has_ended() => current,
            // A track that failed ends the sound: what comes next is up to the listener.
            (Some(current), Some(next)) if current.is_complete() && !next.has_ended() => next,
            _ => return self.complete(),
        };
        if self.is_buffering && !deck.feed.has_ready(SECONDS_AFTER_STALL) {
            return false;
        }
        match deck.feed.take() {
            Supply::Sound(chunk) => {
                deck.start.get_or_insert_with(|| self.converter.end());
                self.converter.push(&chunk, &mut self.pending);
                true
            }
            Supply::Waiting => false,
            Supply::Over(End::Failed(PlaybackFailure::Unreachable)) if deck.retry_early() => false,
            Supply::Over(end) => {
                deck.start.get_or_insert_with(|| self.converter.end());
                deck.end = Some(end);
                end == End::Complete || self.complete()
            }
        }
    }

    /// Nothing follows, so the last frames can go.
    fn complete(&mut self) -> bool {
        let is_new = !self.link.is_complete.load(Ordering::Acquire) && self.current.is_some();
        if is_new {
            self.converter.finish(&mut self.pending);
            self.link.is_complete.store(true, Ordering::Release);
        }
        is_new
    }

    fn follow_playback(&mut self) {
        if self.link.is_clearing() || self.line.is_none() {
            return;
        }
        let played = self.link.played();
        let next_start = self.next.as_ref().and_then(|next| next.start);
        if next_start.is_some_and(|start| played >= start) {
            self.current = self.next.take();
            self.last_position = None;
            if let Some(current) = &self.current {
                let track_id = current.item.track_id.clone();
                (self.on_event)(AudioEvent::Advanced { track_id });
            }
        }
        let is_complete = self.link.is_complete.load(Ordering::Acquire);
        if is_complete && self.pending.is_empty() && played >= self.converter.end() {
            self.finish();
        }
    }

    /// The last sound was heard.
    fn finish(&mut self) {
        let Some(deck) = self.current.take_if(|deck| deck.has_ended()) else {
            return;
        };
        self.next = None;
        let track_id = deck.item.track_id.clone();
        (self.on_event)(match deck.end {
            Some(End::Failed(failure)) => AudioEvent::Failed { track_id, failure },
            _ => AudioEvent::Finished { track_id },
        });
    }

    fn report_buffering(&mut self) {
        let is_complete = self.link.is_complete.load(Ordering::Acquire);
        let is_silent = self.line.is_none() || self.link.is_starved();
        let is_starved = self.is_playing && self.current.is_some() && !is_complete && is_silent;
        if !is_starved {
            self.starved_since = None;
        }
        let since = is_starved.then(|| *self.starved_since.get_or_insert_with(Instant::now));
        let is_buffering = since.is_some_and(|since| since.elapsed() >= BUFFERING_DELAY);
        if is_buffering != self.is_buffering {
            self.is_buffering = is_buffering;
            self.last_position = None;
            (self.on_event)(AudioEvent::Buffering(is_buffering));
        }
    }

    fn report_position(&mut self) {
        let is_due = self
            .last_position
            .is_none_or(|last| last.elapsed() >= POSITION_INTERVAL);
        let is_moving = self.is_playing && !self.link.is_clearing() && !self.link.is_starved();
        if is_due && is_moving && self.line.is_some() {
            self.send_position(self.position());
        }
    }

    fn send_position(&mut self, seconds: f64) {
        if let Some(current) = &self.current {
            self.last_position = Some(Instant::now());
            let duration = current.feed.duration();
            (self.on_event)(AudioEvent::Position { seconds, duration });
        }
    }

    /// Lets the sound card sleep when nothing has played for a while: awake, it keeps the whole
    /// computer from sleeping.
    fn rest(&mut self) {
        let is_wanted = (self.is_playing && self.current.is_some()) || self.link.is_clearing();
        let Some(line) = &mut self.line else {
            self.idle_since = None;
            return;
        };
        if is_wanted {
            self.idle_since = None;
            line.set_awake(true);
        } else if line.is_awake && line.can_rest {
            let since = *self.idle_since.get_or_insert_with(Instant::now);
            if since.elapsed() >= REST_DELAY {
                line.set_awake(false);
                self.idle_since = None;
            }
        }
    }

    /// Seconds into the current track that are being heard now.
    fn position(&self) -> f64 {
        let Some(current) = &self.current else {
            return 0.0;
        };
        let (Some(line), Some(start), false) = (&self.line, current.start, self.link.is_clearing())
        else {
            return current.offset;
        };
        current.offset + seconds_in(self.link.played().saturating_sub(start), line.rate)
    }
}

impl Line {
    fn open(speaker: &dyn Speaker, link: &Arc<Link>) -> Result<Self, NoOutput> {
        // The new ring buffer is empty, so nothing is left of the old one to wait for.
        link.renew();
        let is_lost = Arc::new(AtomicBool::new(false));
        let Opened { output, ring, rate } = speaker.open(link, Arc::clone(&is_lost))?;
        let callbacks = (link.callbacks(), Instant::now());
        Ok(Self {
            output,
            ring,
            rate,
            is_lost,
            is_awake: true,
            can_rest: true,
            callbacks,
        })
    }

    fn is_lost(&mut self, callbacks: u64) -> bool {
        if callbacks != self.callbacks.0 || !self.is_awake {
            self.callbacks = (callbacks, Instant::now());
        }
        self.is_lost.load(Ordering::Acquire) || self.callbacks.1.elapsed() >= SILENT_CARD
    }

    fn set_awake(&mut self, is_awake: bool) {
        if self.is_awake == is_awake {
            return;
        }
        match self.output.set_awake(is_awake) {
            Ok(()) => self.is_awake = is_awake,
            Err(error) if is_awake => {
                log::warn!("the sound card does not answer: {error}");
                self.is_lost.store(true, Ordering::Release);
            }
            Err(error) => {
                log::info!("the sound card cannot rest: {error}");
                self.can_rest = false;
            }
        }
    }
}

#[cfg(test)]
mod tests;
