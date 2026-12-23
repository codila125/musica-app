//! "Shuffle play": a random batch of songs that stands in for the list a page shows.

use std::collections::{HashMap, HashSet};
use std::fmt;

use super::QueueOrigin;
use crate::music::{SourceError, Track};

/// A page's random batch. The page loads it on a worker between [`Self::start`] and
/// [`Self::finish`], then registers and plays it like any other list.
#[derive(Debug, Default)]
pub struct RandomQueue {
    batch: Option<Batch>,
    is_loading: bool,
    /// The song that played when more songs were last asked for, so each asks only once.
    asked_during: Option<String>,
    /// When each song was last heard, counted in songs.
    heard: HashMap<String, usize>,
    last_heard: Option<String>,
}

/// What made songs of a whole library play in a random order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RandomReason {
    /// The shuffle button of a page.
    Button,
    /// The shuffle mode, which ends when the listener leaves it.
    Mode,
}

#[derive(Debug)]
struct Batch {
    origin: QueueOrigin,
    tracks: Vec<Track>,
    reason: RandomReason,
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
        self.replace(origin, tracks, RandomReason::Button);
        Ok(first)
    }

    /// Plays `tracks` in place of the page's own from here on.
    pub fn replace(&mut self, origin: QueueOrigin, tracks: Vec<Track>, reason: RandomReason) {
        self.batch = Some(Batch {
            origin,
            tracks,
            reason,
        });
        self.asked_during = None;
    }

    /// Adds the songs the batch does not have yet.
    pub fn extend(&mut self, tracks: Vec<Track>) {
        if let Some(batch) = &mut self.batch {
            batch.tracks.extend(tracks);
        }
    }

    /// Remembers that a song plays, so shuffling again starts with others.
    pub fn hear(&mut self, id: &str) {
        if self.last_heard.as_deref() == Some(id) {
            return;
        }
        self.last_heard = Some(id.to_owned());
        let latest = self.heard.values().max().copied().unwrap_or_default();
        self.heard.insert(id.to_owned(), latest + 1);
    }

    /// Picks up to `count` songs the batch does not hold: first those not heard yet, then those
    /// heard longest ago.
    pub fn choose(&self, mut found: Vec<Track>, count: usize) -> Vec<Track> {
        let batch = self.batch.iter().flat_map(|batch| &batch.tracks);
        let held: HashSet<&str> = batch.map(|track| track.id.as_str()).collect();
        found.retain(|track| !held.contains(track.id.as_str()));
        self.freshest(found, count)
    }

    /// Like [`Self::choose`], for a batch that starts over.
    pub fn freshest(&self, mut found: Vec<Track>, count: usize) -> Vec<Track> {
        found.sort_by_key(|track| self.heard.get(&track.id).copied().unwrap_or_default());
        found.truncate(count);
        found
    }

    /// Whether to ask for more songs while `playing_id` plays. True once for each song.
    pub fn should_ask(&mut self, playing_id: &str) -> bool {
        let is_new = self.asked_during.as_deref() != Some(playing_id);
        if is_new {
            self.asked_during = Some(playing_id.to_owned());
        }
        is_new
    }

    /// The songs to register instead of the page's own, while random play is on for `origin`.
    pub fn tracks(&self, origin: &QueueOrigin) -> Option<&[Track]> {
        self.batch
            .as_ref()
            .filter(|batch| batch.origin == *origin)
            .map(|batch| batch.tracks.as_slice())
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
        self.asked_during = None;
    }

    /// The listener changed the mode: ends random play that only the shuffle mode asked for.
    pub fn leave_mode(&mut self) {
        self.batch
            .take_if(|batch| batch.reason == RandomReason::Mode);
        self.asked_during = None;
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

    #[test]
    fn chooses_songs_that_were_not_heard_yet() {
        // Given two songs that were heard, b after a
        let mut random = RandomQueue::default();
        random.hear("a");
        random.hear("b");

        // When three of four songs are chosen
        let chosen = random.freshest(tracks(&["b", "a", "c", "d"]), 3);

        // Then the new ones come first, and then the one heard longest ago
        assert_eq!(ids(&chosen), ["c", "d", "a"]);
    }

    #[test]
    fn moves_a_song_that_is_heard_again_to_the_end() {
        // Given a song that was heard before and after another
        let mut random = RandomQueue::default();
        random.hear("a");
        random.hear("b");
        random.hear("a");

        // When both are found again
        let chosen = random.freshest(tracks(&["a", "b"]), 2);

        // Then the one heard longest ago comes first
        assert_eq!(ids(&chosen), ["b", "a"]);
    }

    #[test]
    fn adds_only_songs_the_batch_does_not_hold() {
        // Given a batch of two songs
        let mut random = playing_randomly();

        // When one of them is found again with a new one
        let chosen = random.choose(tracks(&["second", "third"]), 50);
        random.extend(chosen);

        // Then only the new one joins
        let batch = random.tracks(&JELLYFIN).unwrap();
        assert_eq!(ids(batch), ["first", "second", "third"]);
    }

    #[test]
    fn leaves_a_batch_of_the_shuffle_button_alone_when_the_mode_changes() {
        // Given one batch from the button and one from the mode
        let mut by_button = playing_randomly();
        let mut by_mode = RandomQueue::default();
        by_mode.replace(JELLYFIN, tracks(&["a"]), RandomReason::Mode);

        // When the mode changes
        by_button.leave_mode();
        by_mode.leave_mode();

        // Then only the one from the mode ends
        assert!(by_button.tracks(&JELLYFIN).is_some());
        assert_eq!(by_mode.tracks(&JELLYFIN), None);
    }
}
