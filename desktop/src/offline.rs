//! Songs saved on this computer, which play without a connection.

mod view;

pub use view::show;

use crate::library::search::Searched;
use crate::library::song_order::{found, sorted};
use crate::music::Track;
use crate::player::QueueOrigin;
use crate::state::State;

pub const LIST_KEY: &str = "saved songs";

/// The saved songs, searched and in the listener's order.
#[derive(Debug, Default)]
pub struct Offline(Vec<Track>);

impl Offline {
    pub fn songs(&self) -> &[Track] {
        &self.0
    }
}

impl State {
    /// Lists the saved songs again, after they or the way to look at them changed.
    pub fn arrange_offline(&mut self) {
        let query = self.library.search.query_of(&Searched::Offline);
        let songs = found(self.saving.saved(), query);
        self.offline.0 = sorted(songs, self.preferences.sort_offline);
        self.register_songs(&QueueOrigin::Downloads);
    }
}

#[cfg(test)]
mod tests {
    use crate::library::song_queue::SongReference;
    use crate::player::QueueOrigin;
    use crate::player::test_support::{ids, track};
    use crate::state::testing::Bench;

    #[test]
    fn lists_a_saved_song_and_plays_it_without_a_source() {
        // Given a song saved from a server
        let mut bench = Bench::new();
        bench.serve_audio();
        bench.state.save_track(&track("a"));
        bench.settle();
        assert_eq!(ids(bench.state.offline.songs()), ["a"]);

        // When it is pressed
        let song = SongReference::new(&QueueOrigin::Downloads, &track("a"));
        bench.state.press_song(&song);

        // Then it plays from the saved songs
        let player = bench.state.playback.player();
        assert_eq!(player.origin(), Some(&QueueOrigin::Downloads));
        assert!(player.is_playing());
    }

    #[test]
    fn has_the_song_that_played_ready_when_the_app_opens() {
        // Given a saved song that played when the app was closed
        let mut bench = Bench::new();
        bench.serve_audio();
        bench.state.save_track(&track("a"));
        bench.settle();
        let song = SongReference::new(&QueueOrigin::Downloads, &track("a"));
        bench.state.press_song(&song);

        // When it opens again and reads the saved songs
        let mut bench = bench.relaunch();
        bench.state.refresh_saved();
        bench.settle();

        // Then the song is there to go on with
        let player = bench.state.playback.player();
        assert_eq!(player.current_track().unwrap().id, "a");
        assert!(!player.is_playing());
    }
}
