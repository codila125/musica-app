//! Saved songs and playlists in the Mac's own search. Linux has no counterpart.

use std::time::{Duration, Instant};

use rune::{SpotlightItem, spotlight_available, spotlight_replace_domain};

use crate::downloads::storage_key;
use crate::library::song_queue::SongReference;
use crate::music::{PlaylistSummary, SourceKind, Track};
use crate::player::QueueOrigin;
use crate::shell::route::{Route, Target};
use crate::state::State;

const SONGS: &str = "songs";
const PLAYLISTS: &str = "playlists";
const SONG_PREFIX: &str = "song ";
const PLAYLIST_PREFIX: &str = "playlist ";
/// Later than this, opening it would come as a surprise.
const PICK_LASTS: Duration = Duration::from_secs(30);
const AUDIO_TYPE: &str = "public.audio";

fn song_item(track: &Track) -> SpotlightItem {
    let details = [track.artist.as_deref(), track.album.as_deref()];
    let details: Vec<&str> = details.into_iter().flatten().collect();
    SpotlightItem::new(format!("{SONG_PREFIX}{}", storage_key(track)), &track.title)
        .description(details.join(" · "))
        .content_type(AUDIO_TYPE)
}

fn playlist_item(playlist: &PlaylistSummary) -> SpotlightItem {
    SpotlightItem::new(format!("{PLAYLIST_PREFIX}{}", playlist.id), &playlist.name)
        .description("Playlist in Musica")
}

fn replace(domain: &str, items: &[SpotlightItem]) {
    if let Err(error) = spotlight_replace_domain(domain, items) {
        log::warn!("Spotlight was not told about the {domain}: {error:?}");
    }
}

impl State {
    /// Tells Spotlight what can be found. Call when saved songs or playlists have changed.
    pub fn index_for_spotlight(&mut self) {
        if let Some((id, picked)) = self.system.picked.take()
            && picked.elapsed() < PICK_LASTS
            && !self.open_picked(&id)
        {
            self.system.picked = Some((id, picked));
        }
        if self.system.handle.is_none() || !spotlight_available() {
            return;
        }
        let songs: Vec<_> = self.saving.saved().iter().map(song_item).collect();
        let playlists = self.collections.playlists();
        let playlists: Vec<_> = playlists.iter().map(playlist_item).collect();
        self.executor.run(
            move || {
                replace(SONGS, &songs);
                replace(PLAYLISTS, &playlists);
            },
            |_, (), _| {},
        );
    }

    /// Opens what was picked in Spotlight.
    pub fn open_from_spotlight(&mut self, id: &str) {
        self.bring_to_front();
        self.system.picked = (!self.open_picked(id)).then(|| (id.to_owned(), Instant::now()));
    }

    /// Whether it was there to open: when macOS starts the app for this, nothing is loaded yet.
    fn open_picked(&mut self, id: &str) -> bool {
        if let Some(key) = id.strip_prefix(SONG_PREFIX) {
            let mut saved = self.saving.saved().iter();
            let Some(track) = saved.find(|track| storage_key(track) == key).cloned() else {
                return false;
            };
            self.press_song(&SongReference::new(&QueueOrigin::Downloads, &track));
            return true;
        }
        let playlist = id.strip_prefix(PLAYLIST_PREFIX).and_then(|id| {
            let mut playlists = self.collections.playlists().iter();
            playlists.find(|playlist| playlist.id == id).cloned()
        });
        let source = self.sources.active_kind();
        let (Some(playlist), Some(source)) =
            (playlist, source.filter(|kind| *kind != SourceKind::Local))
        else {
            return false;
        };
        self.open_page(Route::Playlist(Target {
            source,
            id: playlist.id,
            name: playlist.name,
        }));
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::saving::Saving;
    use crate::state::testing::{Bench, FakeSource};

    #[test]
    fn opens_the_playlist_that_was_picked() {
        // Given a playlist
        let source = FakeSource::default().with_playlist("p", "Morning");
        let mut bench = Bench::with_source(source);

        // When it is picked in Spotlight
        bench.state.open_from_spotlight("playlist p");

        // Then its page is open
        let route = bench.state.navigation.route();
        assert!(matches!(route, Some(Route::Playlist(target)) if target.name == "Morning"));
    }

    #[test]
    fn ignores_what_is_no_longer_there() {
        // Given an app without playlists
        let mut bench = Bench::with_source(FakeSource::default());

        // When an old result is picked
        bench.state.open_from_spotlight("playlist gone");

        // Then nothing opens
        assert!(bench.state.navigation.route().is_none());
    }

    #[test]
    fn opens_a_saved_song_once_the_saved_songs_are_read() {
        // Given a song picked while the app was closed
        let mut bench = Bench::with_source(FakeSource::default());
        let song = crate::player::test_support::track("a");
        let id = format!("song {}", storage_key(&song));
        bench.state.open_from_spotlight(&id);

        // When the saved songs have been read
        bench.state.saving = Saving::of(vec![song]);
        bench.state.arrange_offline();
        bench.state.index_for_spotlight();

        // Then it plays
        let player = bench.state.playback.player();
        assert_eq!(player.origin(), Some(&QueueOrigin::Downloads));
    }

    #[test]
    fn keeps_addresses_out_of_the_index() {
        // Given a song whose address holds a login
        let track = Track {
            uri: "https://host/a?token=secret".to_owned(),
            ..crate::player::test_support::track("a")
        };

        // When it is described for Spotlight
        let described = format!("{:?}", song_item(&track));

        // Then the login is not in it
        assert!(!described.contains("secret"));
    }
}
