//! Playing the songs of a page.

use rune::Tx;

use crate::music::{SourceError, Track};
use crate::player::shuffle::shuffle;
use crate::player::{Player, QueueOrigin};
use crate::state::State;
use crate::ui::notice::Notice;
use crate::ui::picture_files::Glyph;

/// How many songs of a whole library are lined up in a random order at once.
pub const RANDOM_COUNT: usize = 50;
/// How many are asked for, so enough of them were not heard lately.
pub const RANDOM_CHOICE: usize = 200;

/// Names a song on a page, so a press finds it even after the list has changed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SongReference {
    pub origin: QueueOrigin,
    pub id: String,
    /// Which one, in a playlist that holds the same song twice.
    pub entry: Option<String>,
}

impl SongReference {
    pub fn new(origin: &QueueOrigin, track: &Track) -> Self {
        Self {
            origin: origin.clone(),
            id: track.id.clone(),
            entry: track.playlist_entry_id.clone(),
        }
    }

    fn names(&self, track: &Track) -> bool {
        track.id == self.id && track.playlist_entry_id == self.entry
    }
}

/// What the player does with a song in a list.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SongPlay {
    Other,
    Paused,
    Playing,
}

impl State {
    /// The songs a page shows now. Empty once it has closed.
    pub fn songs_of(&self, origin: &QueueOrigin) -> &[Track] {
        match origin {
            QueueOrigin::Songs(kind) if self.sources.active_kind() == Some(*kind) => {
                self.home.songs()
            }
            QueueOrigin::Songs(_) | QueueOrigin::Files => &[],
            QueueOrigin::Downloads => self.offline.songs(),
            _ => self.library.opened.songs(origin),
        }
    }

    pub fn song(&self, song: &SongReference) -> Option<&Track> {
        let mut songs = self.songs_of(&song.origin).iter();
        songs.find(|track| song.names(track))
    }

    pub fn song_play(&self, track: &Track) -> SongPlay {
        let player = self.playback.player();
        match player.current_track() {
            Some(current) if current.id == track.id && player.is_playing() => SongPlay::Playing,
            Some(current) if current.id == track.id => SongPlay::Paused,
            _ => SongPlay::Other,
        }
    }

    /// Whether one of a page's songs is sounding.
    pub fn is_page_playing(&self, origin: &QueueOrigin) -> bool {
        let player = self.playback.player();
        player.is_playing() && player.origin() == Some(origin)
    }

    /// Hands the player what a page shows, or the shuffled songs that stand in for it.
    pub fn register_songs(&mut self, origin: &QueueOrigin) {
        let songs = self.library.random.tracks(origin);
        let songs = songs.unwrap_or_else(|| self.songs_of(origin)).to_vec();
        self.register_queue(origin.clone(), songs);
    }

    /// Plays a song from its page, or pauses it when it plays already.
    pub fn press_song(&mut self, song: &SongReference) {
        let Some(track) = self.song(song).cloned() else {
            return;
        };
        self.library.random.clear();
        self.start_song(&song.origin, &track);
    }

    fn start_song(&mut self, origin: &QueueOrigin, track: &Track) {
        self.register_songs(origin);
        self.play(|player, now| player.toggle_track(track, origin, now));
    }

    /// The large play button of a page: goes on with its song, or starts at its first one.
    pub fn press_play(&mut self, origin: &QueueOrigin) {
        if self.playback.player().origin() == Some(origin) {
            self.play(Player::toggle);
            return;
        }
        if let Some(first) = self.songs_of(origin).first().cloned() {
            self.library.random.clear();
            self.start_song(origin, &first);
        }
    }

    /// Plays a page's songs in a random order: all of them, or some of a whole library.
    pub fn press_shuffle(&mut self, origin: &QueueOrigin, tx: &mut Tx) {
        if !matches!(origin, QueueOrigin::Songs(_)) {
            let songs = self.songs_of(origin).to_vec();
            self.play_randomly(origin, Ok(songs), tx);
            return;
        }
        let Some(source) = self.sources.active() else {
            return;
        };
        if !self.library.random.start() {
            return;
        }
        let origin = origin.clone();
        self.ask(
            move || source.random_tracks(RANDOM_CHOICE),
            move |state, loaded, tx| {
                let loaded = loaded.map(|songs| state.without_current(songs));
                state.play_randomly(&origin, loaded, tx);
            },
        );
    }

    /// What a random queue is made of: enough songs, but not the one that plays.
    fn without_current(&self, mut songs: Vec<Track>) -> Vec<Track> {
        if let Some(current) = self.playback.player().current_track() {
            songs.retain(|song| song.id != current.id);
        }
        self.library.random.freshest(songs, RANDOM_COUNT)
    }

    /// The song that plays comes last, so another one starts.
    fn play_randomly(
        &mut self,
        origin: &QueueOrigin,
        loaded: Result<Vec<Track>, SourceError>,
        tx: &mut Tx,
    ) {
        let loaded = loaded.map(|songs| {
            let current = self.playback.player().current_track();
            let is_current = |song: &Track| current.is_some_and(|current| current.id == song.id);
            let (last, mut songs): (Vec<Track>, Vec<Track>) =
                songs.into_iter().partition(is_current);
            shuffle(&mut songs, &mut self.playback.pick_index);
            if !songs.is_empty() {
                songs.extend(last);
            }
            songs
        });
        match self.library.random.finish(origin.clone(), loaded) {
            Ok(first) => self.start_song(origin, &first),
            Err(failure) => {
                use crate::player::random_queue::RandomQueueFailure::NoOtherSongs;
                let glyph = if failure == NoOtherSongs {
                    Glyph::Shuffle
                } else {
                    Glyph::Error
                };
                self.notices
                    .show(Notice::new(glyph, failure.to_string()), tx);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use super::{SongPlay, SongReference};
    use crate::music::{SourceError, SourceKind};
    use crate::player::QueueOrigin;
    use crate::player::test_support::{ids, track, tracks};
    use crate::state::testing::{Bench, FakeSource};

    const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);

    fn a_bench(songs: &[&str]) -> Bench {
        Bench::with_source(FakeSource::with_songs(tracks(songs)))
    }

    fn playing(bench: &Bench) -> Option<&str> {
        let player = bench.state.playback.player();
        player.current_track().map(|track| track.id.as_str())
    }

    #[test]
    fn plays_and_pauses_the_song_that_is_pressed() {
        // Given Home with two songs
        let mut bench = a_bench(&["a", "b"]);
        let song = SongReference::new(&SONGS, &track("b"));

        // When the second is pressed twice
        bench.state.press_song(&song);
        let first = bench.state.song_play(&track("b"));
        bench.state.press_song(&song);
        let second = bench.state.song_play(&track("b"));

        // Then it plays, and then pauses
        assert_eq!((first, second), (SongPlay::Playing, SongPlay::Paused));
        assert_eq!(bench.state.song_play(&track("a")), SongPlay::Other);
    }

    #[test]
    fn shuffles_every_song_and_keeps_the_one_that_plays_for_last() {
        // Given a song that plays
        let mut bench = a_bench(&["a", "b", "c"]);
        let song = SongReference::new(&SONGS, &track("a"));
        bench.state.press_song(&song);

        // When the listener shuffles
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();

        // Then another song plays, and the one that was heard comes after all the others
        assert_ne!(playing(&bench), Some("a"));
        let queue = ids(bench.state.library.random.tracks(&SONGS).unwrap());
        assert_eq!((queue.len(), queue.last()), (3, Some(&"a")));
    }

    #[test]
    fn says_so_when_there_is_no_other_song() {
        // Given the only song, playing
        let mut bench = a_bench(&["a"]);
        let song = SongReference::new(&SONGS, &track("a"));
        bench.state.press_song(&song);

        // When the listener shuffles
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();

        // Then it goes on playing and a notice explains why
        assert_eq!(playing(&bench), Some("a"));
        assert!(bench.state.notices.current().is_some());
    }

    #[test]
    fn goes_on_with_the_song_of_the_page_when_play_is_pressed() {
        // Given a page whose second song is paused
        let mut bench = a_bench(&["a", "b"]);
        let song = SongReference::new(&SONGS, &track("b"));
        bench.state.press_song(&song);
        bench.state.press_song(&song);

        // When its play button is pressed
        bench.state.press_play(&SONGS);

        // Then that song goes on
        assert_eq!(playing(&bench), Some("b"));
        assert!(bench.state.is_page_playing(&SONGS));
    }

    #[test]
    fn plays_nothing_from_a_library_that_did_not_load() {
        // Given a server that does not answer
        let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));

        // When the listener shuffles
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();

        // Then nothing plays, and it can be tried again
        assert_eq!(playing(&bench), None);
        assert!(!bench.state.library.random.is_loading());
    }
}
