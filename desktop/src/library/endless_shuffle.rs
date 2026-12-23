//! Shuffling a whole library: only a page of it is loaded, so its other songs are drawn from the
//! source, a few at a time and none twice, for as long as the listener listens.

use crate::library::search::Searched;
use crate::library::song_queue::{RANDOM_CHOICE, RANDOM_COUNT};
use crate::music::Track;
use crate::player::random_queue::RandomReason;
use crate::player::{PlaybackMode, QueueOrigin};
use crate::state::State;

/// How few songs may be left before more are drawn.
const LOW_COUNT: usize = 10;

impl State {
    /// Draws more songs when a shuffled library needs them. Cheap while it does not.
    pub fn keep_shuffling(&mut self) {
        let Some(current) = self.playback.player().current_track().cloned() else {
            return;
        };
        self.library.random.hear(&current.id);
        if self.library_to_draw_from().is_none() || !self.library.random.should_ask(&current.id) {
            return;
        }
        let Some(source) = self.sources.active() else {
            return;
        };
        self.ask(
            move || source.random_tracks(RANDOM_CHOICE),
            |state, found, _| match found {
                Ok(found) => state.line_up_random(found),
                Err(error) => log::warn!("no more random songs: {error}"),
            },
        );
    }

    /// The songs page that plays, when it is shuffled and runs out of songs or never had them all.
    fn library_to_draw_from(&self) -> Option<QueueOrigin> {
        let player = self.playback.player();
        let origin = player.origin()?;
        let is_library = matches!(origin, QueueOrigin::Songs(kind)
            if self.sources.active_kind() == Some(*kind));
        let should_draw = if self.library.random.tracks(origin).is_some() {
            player.mode() != PlaybackMode::Repeat && player.upcoming().len() < LOW_COUNT
        } else {
            player.mode() == PlaybackMode::Shuffle
                && self.home.has_more_songs()
                && self.library.search.query_of(&Searched::Home).is_empty()
        };
        (is_library && should_draw).then(|| origin.clone())
    }

    fn line_up_random(&mut self, found: Vec<Track>) {
        // The listener may have moved on while the songs were on their way.
        let (Some(origin), Some(current)) = (
            self.library_to_draw_from(),
            self.playback.player().current_track().cloned(),
        ) else {
            return;
        };
        let random = &mut self.library.random;
        let mut songs = random.choose(found, RANDOM_COUNT);
        if random.tracks(&origin).is_some() {
            random.extend(songs);
        } else {
            songs.retain(|song| song.id != current.id);
            songs.insert(0, Track::clone(&current));
            random.replace(origin.clone(), songs, RandomReason::Mode);
        }
        self.register_songs(&origin);
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use rune::Tx;

    use crate::library::search::Search;
    use crate::library::song_queue::SongReference;
    use crate::music::SourceKind;
    use crate::player::test_support::{ids, track};
    use crate::player::{Player, QueueOrigin};
    use crate::state::testing::{Bench, FakeSource};

    const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);

    fn a_library_of(count: usize) -> Bench {
        let songs = (0..count).map(|index| track(&format!("song {index}")));
        Bench::with_source(FakeSource::with_songs(songs.collect()))
    }

    fn press(bench: &mut Bench, id: &str) {
        let song = SongReference::new(&SONGS, &track(id));
        bench.state.press_song(&song);
        bench.settle();
    }

    /// Presses Next until `count` songs have played, and returns how many different ones did.
    fn different_songs(bench: &mut Bench, count: usize) -> usize {
        let mut heard = HashSet::new();
        for _ in 0..count {
            let player = bench.state.playback.player();
            heard.extend(player.current_track().map(|track| track.id.clone()));
            bench.state.play(Player::next);
            bench.settle();
        }
        heard.len()
    }

    #[test]
    fn plays_a_whole_library_before_a_song_comes_again_in_shuffle_mode() {
        // Given a library with more songs than Home has loaded, in shuffle mode
        let mut bench = a_library_of(180);
        press(&mut bench, "song 3");
        bench.state.cycle_playback_mode();
        bench.settle();

        // When as many songs play as there are
        let heard = different_songs(&mut bench, 180);

        // Then each of them played once
        assert_eq!(heard, 180);
    }

    #[test]
    fn plays_a_whole_library_before_a_song_comes_again_after_the_shuffle_button() {
        // Given a library that plays from the shuffle button
        let mut bench = a_library_of(180);
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();

        // When as many songs play as there are
        let heard = different_songs(&mut bench, 180);

        // Then each of them played once
        assert_eq!(heard, 180);
    }

    #[test]
    fn starts_with_other_songs_when_shuffle_is_pressed_again() {
        // Given a library that plays from the shuffle button for thirty songs
        let mut bench = a_library_of(180);
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();
        let first: HashSet<String> = bench
            .state
            .playback
            .player()
            .queue()
            .iter()
            .take(30)
            .map(|track| track.id.clone())
            .collect();
        different_songs(&mut bench, 30);

        // When it is pressed again
        bench.state.press_shuffle(&SONGS, &mut Tx::default());
        bench.settle();

        // Then none of the songs that were heard is lined up
        let queue = bench.state.playback.player().queue();
        assert_eq!(queue.len(), 50);
        assert!(queue.iter().all(|track| !first.contains(&track.id)));
    }

    #[test]
    fn goes_back_to_the_page_when_shuffle_mode_ends() {
        // Given a library in shuffle mode
        let mut bench = a_library_of(180);
        press(&mut bench, "song 3");
        bench.state.cycle_playback_mode();
        bench.settle();

        // When the mode goes on to repeat and back to normal, and a song is pressed
        bench.state.cycle_playback_mode();
        bench.state.cycle_playback_mode();
        press(&mut bench, "song 4");

        // Then the songs of the page follow in their order
        let upcoming = bench.state.playback.player().upcoming();
        assert_eq!(ids(upcoming).first(), Some(&"song 5"));
    }

    #[test]
    fn shuffles_only_what_was_searched_for() {
        // Given a search that finds more songs than one page of them
        let mut bench = a_library_of(180);
        bench.state.library.search = Search::of("song 1");
        bench.state.search_home();
        bench.settle();
        press(&mut bench, "song 10");

        // When shuffle turns on
        bench.state.cycle_playback_mode();
        bench.settle();

        // Then only songs that were found are lined up
        let queue = bench.state.playback.player().queue();
        assert!(ids(queue).iter().all(|id| id.starts_with("song 1")));
    }
}
