use super::super::AudioItem;
use super::super::feed::{End, Feed};

/// A track being decoded, and its place in what the sound card plays.
pub struct Deck {
    pub item: AudioItem,
    pub feed: Feed,
    /// Seconds into the track at which its sound begins.
    pub offset: f64,
    /// The frame, counted since the ring buffer was last empty, that begins this track.
    pub start: Option<u64>,
    /// Set once the last sound of the track was taken.
    pub end: Option<End>,
}

impl Deck {
    pub fn new(item: AudioItem, offset: f64) -> Self {
        let feed = Feed::open(&item, offset);
        Self {
            item,
            feed,
            offset,
            start: None,
            end: None,
        }
    }

    pub const fn has_ended(&self) -> bool {
        self.end.is_some()
    }

    /// Goes to a position, as if nothing of the track had been played.
    pub fn rewind(&mut self, seconds: f64) {
        self.feed.seek(seconds);
        self.offset = seconds;
        self.start = None;
        self.end = None;
    }
}
