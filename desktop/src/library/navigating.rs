//! Going from page to page. Pages that are closed let go of their songs.

use crate::shell::navigation::Navigation;
use crate::shell::route::{Route, Target};
use crate::shell::tabs::Tab;
use crate::state::State;

impl State {
    /// The one way to change what page is open: whatever a page leaves behind is tidied up.
    pub fn navigate<T>(&mut self, change: impl FnOnce(&mut Navigation<Route>) -> T) -> T {
        let turn = self.navigation.turns();
        let answer = change(&mut self.navigation);
        self.end_search();
        if self.navigation.turns() != turn {
            self.library.sort_card.close();
            self.close_left_pages();
        }
        answer
    }

    pub fn select_tab(&mut self, tab: Tab) {
        self.navigate(|navigation| navigation.select_tab(tab));
        if tab == Tab::Playlists {
            self.refresh_collections();
        }
    }

    pub fn go_back(&mut self) -> bool {
        self.navigate(Navigation::go_back)
    }

    pub fn open_page(&mut self, route: Route) {
        if self.navigation.route() == Some(&route) {
            return;
        }
        self.navigate(|navigation| navigation.open(route.clone()));
        self.load_opened(route);
    }

    /// Something in the open source, to open a page of. `None` while there is no source.
    pub fn target(&self, id: &str, name: &str) -> Option<Target> {
        self.sources.active_kind().map(|source| Target {
            source,
            id: id.to_owned(),
            name: name.to_owned(),
        })
    }

    /// The key of the list on screen, which is also where its place is remembered.
    pub fn page_key(&self) -> &str {
        if let Some(route) = self.navigation.route() {
            return self.library.opened.key(route);
        }
        match self.navigation.tab() {
            Tab::Home => crate::home::list_key(self.preferences.library_view),
            Tab::Offline => crate::offline::LIST_KEY,
            Tab::Playlists => crate::playlists::LIST_KEY,
            Tab::Settings => "",
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::music::SourceKind;
    use crate::player::QueueOrigin;
    use crate::player::test_support::{ids, tracks};
    use crate::shell::route::Route;
    use crate::shell::tabs::Tab;
    use crate::state::testing::{Bench, FakeSource};

    fn a_bench_with_an_album() -> (Bench, QueueOrigin) {
        let mut bench = Bench::with_source(FakeSource::with_songs(tracks(&["a", "b"])));
        let target = bench.state.target("low", "Low").unwrap();
        bench.state.open_page(Route::Album(target));
        bench.settle();
        let origin = QueueOrigin::Album {
            source: SourceKind::Jellyfin,
            id: "low".to_owned(),
        };
        (bench, origin)
    }

    #[test]
    fn keeps_a_page_that_is_open_in_another_tab() {
        // Given an album opened from Home
        let (mut bench, origin) = a_bench_with_an_album();

        // When the listener looks at another tab
        bench.state.select_tab(Tab::Settings);

        // Then its songs are still there to go back to
        assert_eq!(ids(bench.state.songs_of(&origin)), ["a", "b"]);
    }

    #[test]
    fn lets_go_of_a_page_that_is_closed() {
        // Given an album opened from Home
        let (mut bench, origin) = a_bench_with_an_album();

        // When the listener goes back
        let went_back = bench.state.go_back();

        // Then its songs are gone
        assert!(went_back);
        assert_eq!(bench.state.songs_of(&origin), []);
    }
}
