//! The search of the page that is open. There is one at a time: leaving the page ends it.

use rune::{TextEdit, Tx};

use crate::library::opened_page::is_collection;
use crate::shell::navigation::{Navigation, SearchBar};
use crate::shell::route::Route;
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::ui::field::{SearchActions, SearchField};

/// Long enough to type the next letter, short enough to feel immediate.
const TYPING_PAUSE_SECONDS: f64 = 0.3;

/// A list that can be searched.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Searched {
    Home,
    Offline,
    Page(Route),
}

#[derive(Debug, Default)]
pub struct Search {
    edit: TextEdit,
    /// What the list is searched for: the words once typing pauses.
    query: String,
    /// The list the query is for. Every other one stays whole.
    list: Option<Searched>,
    due_at: Option<f64>,
}

impl Search {
    pub const fn edit(&self) -> &TextEdit {
        &self.edit
    }

    pub fn query(&self) -> &str {
        &self.query
    }

    /// What `list` is searched for: nothing, unless it is the one that is open.
    pub fn query_of(&self, list: &Searched) -> &str {
        if self.list.as_ref() == Some(list) {
            &self.query
        } else {
            ""
        }
    }

    /// A search that has been made, for pictures of the app.
    #[cfg(debug_assertions)]
    pub fn of(words: &str) -> Self {
        Self {
            edit: TextEdit::new(words),
            query: words.to_owned(),
            list: Some(Searched::Home),
            due_at: None,
        }
    }

    pub const ACTIONS: SearchActions<State> = SearchActions {
        edit: |state| &mut state.library.search.edit,
        changed: State::search_typed,
        submitted: |state, tx| state.search_now(tx),
        cancelled: |state, _| state.navigate(Navigation::close_search),
    };
}

impl State {
    /// Opens the search of this page, ready to type in.
    pub fn open_search(&mut self, tx: &mut Tx) {
        self.navigate(|navigation| navigation.open_search(is_collection));
        tx.focus_when_shown(SearchField::KEY, false);
    }

    fn search_typed(&mut self, tx: &mut Tx) {
        if self.library.search.edit.text.is_empty() {
            self.search_now(tx);
            return;
        }
        let due = tx.clock() + TYPING_PAUSE_SECONDS;
        self.library.search.due_at = Some(due);
        tx.wake_at(due);
    }

    /// Searches once typing has paused. Returns whether it did.
    pub fn search_when_due(&mut self, now: f64, tx: &mut Tx) -> bool {
        let is_due = self.library.search.due_at.is_some_and(|due| due <= now);
        if is_due {
            self.search_now(tx);
        }
        is_due
    }

    fn search_now(&mut self, tx: &mut Tx) {
        let search = &mut self.library.search;
        search.due_at = None;
        let query = search.edit.text.trim();
        if query == search.query {
            return;
        }
        search.query = query.to_owned();
        search.list = match (self.navigation.route(), self.navigation.tab()) {
            (Some(route), _) => Some(Searched::Page(route.clone())),
            (None, Tab::Home) => Some(Searched::Home),
            (None, Tab::Offline) => Some(Searched::Offline),
            (None, Tab::Playlists | Tab::Settings) => None,
        };
        let list = search.list.clone();
        self.search_list(list.as_ref());
        tx.scroll_to_instant(self.page_key(), 0.0, 0.0);
    }

    /// Shows whole lists again once the search bar has closed.
    pub(super) fn end_search(&mut self) {
        if self.navigation.search() == SearchBar::Open {
            return;
        }
        let left = std::mem::take(&mut self.library.search);
        if !left.query.is_empty() {
            self.search_list(left.list.as_ref());
        }
    }

    /// Lists again what was found. A queue that plays from another page is left alone.
    fn search_list(&mut self, list: Option<&Searched>) {
        match list {
            Some(Searched::Home) => self.search_home(),
            Some(Searched::Offline) => self.arrange_offline(),
            Some(Searched::Page(_)) => self.arrange_collections(),
            None => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use crate::library::song_queue::SongReference;
    use crate::music::SourceKind;
    use crate::player::QueueOrigin;
    use crate::player::test_support::{ids, track, tracks};
    use crate::shell::tabs::Tab;
    use crate::state::testing::{Bench, FakeSource};

    #[test]
    fn leaves_the_queue_of_another_page_alone() {
        // Given a song that plays from Home, and the saved songs open
        let source = FakeSource::with_songs(tracks(&["blue", "red"]));
        let mut bench = Bench::with_source(source);
        let origin = QueueOrigin::Songs(SourceKind::Jellyfin);
        let song = SongReference::new(&origin, &track("blue"));
        bench.state.press_song(&song);
        bench.state.select_tab(Tab::Offline);

        // When they are searched for a word that is in its title
        bench.state.open_search(&mut Tx::default());
        bench.state.library.search.edit.insert("blue");
        bench.state.search_now(&mut Tx::default());
        bench.settle();

        // Then the other song still follows it
        assert_eq!(ids(bench.state.playback.player().upcoming()), ["red"]);
    }

    fn a_bench_searching(words: &str) -> Bench {
        let source = FakeSource::with_songs(tracks(&["blue", "red"]));
        let mut bench = Bench::with_source(source);
        bench.state.open_search(&mut Tx::default());
        bench.state.library.search.edit.insert(words);
        bench.state.search_typed(&mut Tx::default());
        bench
    }

    #[test]
    fn searches_once_typing_pauses() {
        // Given a word being typed
        let mut bench = a_bench_searching("bl");

        // When a moment passes, and then a longer one
        let too_early = bench.state.search_when_due(0.1, &mut Tx::default());
        let in_time = bench.state.search_when_due(0.4, &mut Tx::default());
        bench.settle();

        // Then the list is searched after the pause
        assert!(!too_early && in_time);
        assert_eq!(ids(bench.state.home.songs()), ["blue"]);
    }

    #[test]
    fn shows_everything_again_after_the_search() {
        // Given a search that found something
        let mut bench = a_bench_searching("bl");
        bench.state.search_when_due(1.0, &mut Tx::default());
        bench.settle();

        // When the listener leaves it
        bench.state.go_back();
        bench.settle();

        // Then every song is back and nothing is searched for
        assert_eq!(ids(bench.state.home.songs()), ["blue", "red"]);
        assert_eq!(bench.state.library.search.query(), "");
    }
}
