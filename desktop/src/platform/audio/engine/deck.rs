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
    /// Whether it was opened ahead of its turn, and not tried again since.
    can_retry: bool,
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
            can_retry: false,
        }
    }

    /// A track that is opened before its turn.
    pub fn ahead(item: AudioItem) -> Self {
        Self {
            can_retry: true,
            ..Self::new(item, 0.0)
        }
    }

    pub fn is_complete(&self) -> bool {
        self.end == Some(End::Complete)
    }

    /// Tries a track again whose turn has come: it was opened early, and the network may be back
    /// by now. Says whether it does, which is only once.
    pub fn retry_early(&mut self) -> bool {
        let should_retry = self.can_retry && self.start.is_none();
        if should_retry {
            self.can_retry = false;
            self.rewind(self.offset);
        }
        should_retry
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
