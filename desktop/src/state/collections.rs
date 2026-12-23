//! The open source's playlists and favorites, and changes to them.

use std::collections::{HashMap, HashSet};

use rune::Tx;

use crate::music::{MusicSource, PlaylistSummary, SourceError, SourceKind, Track};
use crate::state::State;
use crate::state::paged_list::Loading;

/// Changes show at once and are taken back when the source refuses them.
#[derive(Debug, Default)]
pub struct Collections {
    playlists: Vec<PlaylistSummary>,
    favorites: HashSet<String>,
    loading: Loading,
    /// Songs whose heart the source is being told about, and how it should be in the end.
    telling: HashMap<String, bool>,
    /// Counts changes, so an answer from before one of them is not taken for the latest.
    changes: u32,
}

type Loaded = (Vec<PlaylistSummary>, Vec<String>);

fn load(source: &dyn MusicSource) -> Result<Loaded, SourceError> {
    let playlists = if source.kind() == SourceKind::Local {
        Vec::new()
    } else {
        source.playlists()?
    };
    Ok((playlists, source.favorite_ids()?))
}

impl Collections {
    /// Playlists and favorites that are already there, for pictures of the app.
    #[cfg(debug_assertions)]
    pub fn of(playlists: Vec<PlaylistSummary>, favorites: HashSet<String>) -> Self {
        Self {
            playlists,
            favorites,
            ..Self::default()
        }
    }

    pub fn playlists(&self) -> &[PlaylistSummary] {
        &self.playlists
    }

    pub const fn loading(&self) -> Loading {
        self.loading
    }

    pub fn is_favorite(&self, track: &Track) -> bool {
        self.favorites.contains(&track.id)
    }

    pub fn favorite_count(&self) -> usize {
        self.favorites.len()
    }

    fn mark(&mut self, track_id: &str, is_favorite: bool) {
        if is_favorite {
            self.favorites.insert(track_id.to_owned());
        } else {
            self.favorites.remove(track_id);
        }
    }

    /// Takes in what the source has, with the hearts it has not heard of yet.
    fn adopt(&mut self, (playlists, favorites): Loaded) {
        self.playlists = playlists;
        self.favorites = favorites.into_iter().collect();
        self.loading = Loading::Idle;
        for (track_id, is_favorite) in self.telling.clone() {
            self.mark(&track_id, is_favorite);
        }
    }

    fn count(&mut self, playlist_id: &str, change: isize) {
        let playlist = self
            .playlists
            .iter_mut()
            .find(|playlist| playlist.id == playlist_id);
        if let Some(playlist) = playlist {
            playlist.track_count = playlist.track_count.saturating_add_signed(change);
        }
    }
}

impl State {
    /// Loads the open source's playlists and favorites afresh.
    pub fn load_collections(&mut self) {
        self.collections = Collections::default();
        if self.sources.active().is_none() {
            self.index_for_spotlight();
            return;
        }
        self.collections.loading = Loading::First;
        self.ask_for_collections();
    }

    /// Looks for changes made elsewhere. What is shown stays until the answer comes.
    pub fn refresh_collections(&self) {
        if self.collections.loading == Loading::Idle {
            self.ask_for_collections();
        }
    }

    fn ask_for_collections(&self) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let changes = self.collections.changes;
        self.ask(
            move || load(&*source),
            move |state, loaded, _| match loaded {
                Ok(_) if state.collections.changes != changes => state.ask_for_collections(),
                Ok(loaded) => {
                    state.collections.adopt(loaded);
                    state.follow_system();
                    state.index_for_spotlight();
                }
                Err(error) => {
                    log::warn!("playlists and favorites did not load: {error}");
                    if state.collections.loading == Loading::First {
                        state.collections.loading = Loading::Failed(error);
                    }
                }
            },
        );
    }

    /// Adds `track` to the open source's favorites, or takes it out.
    pub fn toggle_favorite(&mut self, track: &Track) {
        if self.sources.active().is_none() {
            return;
        }
        let is_favorite = !self.collections.is_favorite(track);
        self.mark_favorite(track, is_favorite);
        let telling = &mut self.collections.telling;
        // One request at a time, so that two quick presses cannot overtake each other.
        if telling.insert(track.id.clone(), is_favorite).is_none() {
            self.tell_favorite(track.clone(), is_favorite);
        }
    }

    fn tell_favorite(&mut self, track: Track, is_favorite: bool) {
        let Some(source) = self.sources.active() else {
            return;
        };
        self.collections
            .telling
            .insert(track.id.clone(), is_favorite);
        let asked = track.id.clone();
        self.ask(
            move || source.set_favorite(&asked, is_favorite),
            move |state, told, tx| {
                let wanted = state.collections.telling.remove(&track.id);
                let is_wanted = wanted.is_none_or(|wanted| wanted == is_favorite);
                state.collections.changes += u32::from(told.is_ok());
                match (told, is_wanted) {
                    (Ok(()), false) => state.tell_favorite(track, !is_favorite),
                    (Err(_), true) => {
                        state.mark_favorite(&track, !is_favorite);
                        state.notify_failure("Couldn’t update your Favorites", tx);
                    }
                    (Ok(()), true) | (Err(_), false) => {}
                }
            },
        );
    }

    fn mark_favorite(&mut self, track: &Track, is_favorite: bool) {
        self.collections.mark(&track.id, is_favorite);
        self.change_favorites_page(track, is_favorite);
    }

    pub fn add_to_playlist(&mut self, playlist_id: &str, track: &Track) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let (playlist, track) = (playlist_id.to_owned(), track.id.clone());
        let asked = playlist.clone();
        self.ask(
            move || source.add_to_playlist(&asked, &track),
            move |state, added, tx| match added {
                Ok(()) => {
                    state.collections.changes += 1;
                    state.collections.count(&playlist, 1);
                    state.reload_playlist_page(&playlist);
                }
                Err(_) => state.notify_failure("Couldn’t add this song to the playlist", tx),
            },
        );
    }

    /// `track` comes from the playlist, so it knows its place in it. `then` runs once it is gone.
    pub fn remove_from_playlist(
        &mut self,
        playlist_id: &str,
        track: &Track,
        then: impl FnOnce(&mut Self) + Send + 'static,
    ) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let (playlist, track) = (playlist_id.to_owned(), track.clone());
        let asked = playlist.clone();
        self.ask(
            move || source.remove_from_playlist(&asked, &track),
            move |state, removed, tx| match removed {
                Ok(()) => {
                    state.collections.changes += 1;
                    state.collections.count(&playlist, -1);
                    then(state);
                }
                Err(_) => {
                    state.notify_failure("Couldn’t remove this song from the playlist", tx);
                }
            },
        );
    }

    /// Makes an empty playlist, then hands its id to `then`, or `None` when it could not be made.
    pub fn create_playlist(
        &mut self,
        name: &str,
        then: impl FnOnce(&mut Self, Option<String>, &mut Tx) + Send + 'static,
    ) {
        let name = name.trim().to_owned();
        let Some(source) = self.sources.active().filter(|_| !name.is_empty()) else {
            return;
        };
        let asked = name.clone();
        self.ask(
            move || source.create_playlist(&asked),
            move |state, created, tx| {
                if let Ok(id) = &created {
                    let id = id.clone();
                    let playlist = PlaylistSummary {
                        id,
                        name,
                        track_count: 0,
                    };
                    state.collections.playlists.push(playlist);
                    state.collections.changes += 1;
                    state.index_for_spotlight();
                }
                then(state, created.ok(), tx);
            },
        );
    }

    /// `then` hears whether the playlist is gone.
    pub fn delete_playlist(
        &mut self,
        playlist_id: &str,
        then: impl FnOnce(&mut Self, Result<(), SourceError>, &mut Tx) + Send + 'static,
    ) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let id = playlist_id.to_owned();
        let asked = id.clone();
        self.ask(
            move || source.delete_playlist(&asked),
            move |state, deleted, tx| {
                if deleted.is_ok() {
                    state
                        .collections
                        .playlists
                        .retain(|playlist| playlist.id != id);
                    state.collections.changes += 1;
                    state.index_for_spotlight();
                }
                then(state, deleted, tx);
            },
        );
    }

    /// Asks the open source something. The answer is dropped once another source is open.
    pub fn ask<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> T + Send + 'static,
        apply: impl FnOnce(&mut Self, T, &mut Tx) + Send + 'static,
    ) {
        let generation = self.sources.generation();
        self.executor.run(work, move |state, answer, tx| {
            if state.sources.generation() == generation {
                apply(state, answer, tx);
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use crate::music::SourceError;
    use crate::player::test_support::track;
    use crate::shell::tabs::Tab;
    use crate::state::testing::{Bench, FakeSource};

    #[test]
    fn marks_a_favorite_at_once_and_keeps_it() {
        // Given a source without favorites
        let mut bench = Bench::with_source(FakeSource::default());

        // When a song is liked
        bench.state.toggle_favorite(&track("a"));
        let is_shown_at_once = bench.state.collections.is_favorite(&track("a"));
        bench.settle();

        // Then the heart fills right away and stays
        assert!(is_shown_at_once && bench.state.collections.is_favorite(&track("a")));
    }

    #[test]
    fn takes_a_favorite_back_when_the_source_refuses() {
        // Given a source that fails
        let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));

        // When a song is liked
        bench.state.toggle_favorite(&track("a"));
        bench.settle();

        // Then the heart is empty again and the listener is told
        assert!(!bench.state.collections.is_favorite(&track("a")));
        assert!(bench.state.notices.current().is_some());
    }

    #[test]
    fn leaves_the_heart_as_it_was_when_two_quick_presses_fail() {
        // Given a source that fails
        let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));

        // When a song is liked and unliked before the first answer
        bench.state.toggle_favorite(&track("a"));
        bench.state.toggle_favorite(&track("a"));
        bench.settle();

        // Then its heart is empty, as the source has it
        assert!(!bench.state.collections.is_favorite(&track("a")));
    }

    #[test]
    fn tells_the_source_the_last_of_several_quick_presses() {
        // Given a source without favorites
        let mut bench = Bench::with_source(FakeSource::default());

        // When a heart is pressed three times in a row
        for _ in 0..3 {
            bench.state.toggle_favorite(&track("a"));
        }
        bench.settle();

        // Then the source has it too
        let source = bench.state.sources.active().unwrap();
        assert_eq!(source.favorite_ids(), Ok(vec!["a".to_owned()]));
    }

    #[test]
    fn keeps_a_heart_pressed_while_the_favorites_load() {
        // Given favorites that are being loaded
        let mut bench = Bench::with_source(FakeSource::default());
        bench.state.load_collections();

        // When a song is liked before they arrive
        bench.state.toggle_favorite(&track("a"));
        bench.settle();

        // Then the older answer does not take it back
        assert!(bench.state.collections.is_favorite(&track("a")));
    }

    #[test]
    fn finds_a_playlist_made_elsewhere() {
        // Given a source whose playlists were read
        let mut bench = Bench::with_source(FakeSource::default());
        let source = bench.state.sources.active().unwrap();
        source.create_playlist("Made on the phone").unwrap();

        // When the listener goes to the playlists
        bench.state.select_tab(Tab::Playlists);
        bench.settle();

        // Then it is there
        let playlists = bench.state.collections.playlists();
        assert_eq!(playlists[0].name, "Made on the phone");
    }

    #[test]
    fn counts_songs_as_they_are_added_and_removed() {
        // Given an empty playlist
        let mut bench = Bench::with_source(FakeSource::default().with_playlist("p", "Morning"));

        // When two songs are added and one is removed
        bench.state.add_to_playlist("p", &track("a"));
        bench.state.add_to_playlist("p", &track("b"));
        bench.state.remove_from_playlist("p", &track("a"), |_| {});
        bench.settle();

        // Then one is left
        assert_eq!(bench.state.collections.playlists()[0].track_count, 1);
    }

    #[test]
    fn lists_a_new_playlist_until_it_is_deleted() {
        // Given a source without playlists
        let mut bench = Bench::with_source(FakeSource::default());

        // When one is made
        bench.state.create_playlist("  Evening ", |_, _, _| {});
        bench.settle();
        let names: Vec<_> = bench.state.collections.playlists().to_vec();

        // Then it is listed by its tidy name, and gone after it is deleted
        assert_eq!(names[0].name, "Evening");
        bench.state.delete_playlist(&names[0].id, |_, _, _| {});
        bench.settle();
        assert_eq!(bench.state.collections.playlists(), []);
    }
}
