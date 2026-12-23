//! "Shuffle play": a random batch of songs that stands in for the list a page shows.

use std::fmt;

use super::QueueOrigin;
use crate::music::{SourceError, Track};

/// A page's random batch. The page loads it on a worker between [`Self::start`] and
/// [`Self::finish`], then registers and plays it like any other list.
#[derive(Debug, Default)]
pub struct RandomQueue {
    batch: Option<(QueueOrigin, Vec<Track>)>,
    is_loading: bool,
}

/// Why no random song started, in the words of the notice to show.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RandomQueueFailure {
    NoOtherSongs,
    CouldNotLoad,
}

impl fmt::Display for RandomQueueFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::NoOtherSongs => "No other songs to play",
            Self::CouldNotLoad => "Couldn’t shuffle your songs",
        })
    }
}

impl RandomQueue {
    /// True when the page should load a batch now; false while one is already on its way.
    pub const fn start(&mut self) -> bool {
        let should_load = !self.is_loading;
        self.is_loading = true;
        should_load
    }

    /// Takes the loaded batch and returns the song to play first.
    pub fn finish(
        &mut self,
        origin: QueueOrigin,
        loaded: Result<Vec<Track>, SourceError>,
    ) -> Result<Track, RandomQueueFailure> {
        self.is_loading = false;
        let tracks = loaded.map_err(|error| {
            log::warn!("random songs did not load: {error}");
            RandomQueueFailure::CouldNotLoad
        })?;
        let first = tracks
            .first()
            .cloned()
            .ok_or(RandomQueueFailure::NoOtherSongs)?;
        self.batch = Some((origin, tracks));
        Ok(first)
    }

    /// The songs to register instead of the page's own, while random play is on for `origin`.
    pub fn tracks(&self, origin: &QueueOrigin) -> Option<&[Track]> {
        self.batch
            .as_ref()
            .filter(|(loaded_for, _)| loaded_for == origin)
            .map(|(_, tracks)| tracks.as_slice())
    }

    /// The batch on its way will not arrive, as another source is open.
    pub const fn stop_waiting(&mut self) {
        self.is_loading = false;
    }

    pub const fn is_loading(&self) -> bool {
        self.is_loading
    }

    /// Ends random play, for when the listener picks a song from the list.
    pub fn clear(&mut self) {
        self.batch = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::SourceKind;
    use crate::player::test_support::{ids, tracks};

    const JELLYFIN: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);
    const SUBSONIC: QueueOrigin = QueueOrigin::Songs(SourceKind::Subsonic);

    fn playing_randomly() -> RandomQueue {
        let mut random = RandomQueue::default();
        random.start();
        random
            .finish(JELLYFIN, Ok(tracks(&["first", "second"])))
            .unwrap();
        random
    }

    #[test]
    fn plays_the_first_song_of_the_batch() {
        // Given a batch that is loading
        let mut random = RandomQueue::default();
        random.start();

        // When it arrives
        let first = random.finish(JELLYFIN, Ok(tracks(&["first", "second"])));

        // Then its first song plays from a queue of the whole batch
        assert_eq!(first.unwrap().id, "first");
        assert_eq!(ids(random.tracks(&JELLYFIN).unwrap()), ["first", "second"]);
    }

    #[test]
    fn ends_when_cleared() {
        // Given random play
        let mut random = playing_randomly();

        // When it is cleared
        random.clear();

        // Then there is no batch
        assert_eq!(random.tracks(&JELLYFIN), None);
    }

    #[test]
    fn does_not_apply_to_another_source() {
        // Given random play for Jellyfin
        let random = playing_randomly();

        // When Subsonic's page asks for the batch
        let batch = random.tracks(&SUBSONIC);

        // Then it does not apply
        assert_eq!(batch, None);
    }

    #[test]
    fn ignores_presses_while_a_batch_is_loading() {
        // Given a batch that is loading
        let mut random = RandomQueue::default();
        assert!(random.start());

        // When the listener presses again
        let should_load = random.start();

        // Then nothing more is loaded
        assert!(!should_load);
        assert!(random.is_loading());
    }

    #[test]
    fn says_when_there_is_no_other_song() {
        // Given a batch that is loading
        let mut random = RandomQueue::default();
        random.start();

        // When it turns out empty
        let failure = random.finish(JELLYFIN, Ok(Vec::new())).unwrap_err();

        // Then the listener is told, and can press again
        assert_eq!(failure.to_string(), "No other songs to play");
        assert!(!random.is_loading());
    }

    #[test]
    fn says_when_the_songs_did_not_load() {
        // Given a batch that is loading
        let mut random = RandomQueue::default();
        random.start();

        // When the server does not answer
        let failure = random
            .finish(JELLYFIN, Err(SourceError::Unreachable))
            .unwrap_err();

        // Then the listener is told
        assert_eq!(failure.to_string(), "Couldn’t shuffle your songs");
    }
}
