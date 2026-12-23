//! What the listener can ask of the engine.

use std::sync::atomic::Ordering;

use super::super::{AudioItem, PlaybackStart};
use super::{Converter, Deck, Engine};

impl Engine {
    pub fn load(&mut self, item: AudioItem, start_seconds: f64, starts: PlaybackStart) {
        self.current = Some(Deck::new(item, start_seconds.max(0.0)));
        self.next = None;
        self.last_position = None;
        // The player shows no spinner for a new track, so it has to be told again.
        self.is_buffering = false;
        self.starved_since = None;
        self.start_over();
        self.set_playing(starts == PlaybackStart::Playing);
    }

    pub fn set_next(&mut self, item: Option<AudioItem>) {
        if self.current.is_none() || self.next.as_ref().map(|next| &next.item) == item.as_ref() {
            return;
        }
        let is_heard_soon = self.next.as_ref().is_some_and(|next| next.start.is_some());
        let position = self.position();
        self.next = item.map(Deck::ahead);
        if is_heard_soon {
            // The first moments of the old one are already on their way to the sound card.
            self.rewind(position);
        } else if self.next.is_some() {
            self.link.is_complete.store(false, Ordering::Release);
        }
    }

    pub fn set_playing(&mut self, is_playing: bool) {
        if is_playing && !self.is_playing {
            self.last_position = None;
        }
        self.is_playing = is_playing;
        self.link.is_playing.store(is_playing, Ordering::Release);
    }

    pub fn seek(&mut self, seconds: f64) {
        if self.current.is_none() {
            return;
        }
        let seconds = seconds.max(0.0);
        self.rewind(seconds);
        self.send_position(seconds);
    }

    pub fn set_volume(&self, volume: f32) {
        self.link.set_volume(volume);
    }

    pub fn stop(&mut self) {
        self.current = None;
        self.next = None;
        self.start_over();
        self.set_playing(false);
    }

    /// Plays the current track from a position, and what follows it from its start.
    pub(super) fn rewind(&mut self, seconds: f64) {
        if let Some(current) = &mut self.current {
            current.rewind(seconds);
        }
        if let Some(next) = self.next.as_mut().filter(|next| next.start.is_some()) {
            next.rewind(0.0);
        }
        self.start_over();
    }

    /// Forgets all sound that was not heard yet.
    fn start_over(&mut self) {
        self.pending.clear();
        self.link.is_complete.store(false, Ordering::Release);
        if let Some(line) = &self.line {
            self.converter = Converter::new(line.rate);
            self.link.clear();
        }
    }
}
