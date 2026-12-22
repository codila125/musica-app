//! The search of the page that is open. There is one at a time: leaving the page ends it.

use rune::{TextEdit, Tx};

use crate::shell::navigation::{Navigation, SearchBar};
use crate::state::State;
use crate::ui::field::{SearchActions, SearchField};

/// Long enough to type the next letter, short enough to feel immediate.
const TYPING_PAUSE_SECONDS: f64 = 0.3;

#[derive(Debug, Default)]
pub struct Search {
    edit: TextEdit,
    /// What the list is searched for: the words once typing pauses.
    query: String,
    due_at: Option<f64>,
}

impl Search {
    pub const fn edit(&self) -> &TextEdit {
        &self.edit
    }

    pub fn query(&self) -> &str {
        &self.query
    }

    /// A search that has been made, for pictures of the app.
    #[cfg(debug_assertions)]
    pub fn of(words: &str) -> Self {
        Self {
            edit: TextEdit::new(words),
            query: words.to_owned(),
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
        self.navigate(Navigation::open_search);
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
        self.search_pages();
        tx.scroll_to_instant(self.page_key(), 0.0, 0.0);
    }

    /// Shows whole lists again once the search bar has closed.
    pub(super) fn end_search(&mut self) {
        if self.navigation.search() == SearchBar::Open {
            return;
        }
        let had_query = !self.library.search.query.is_empty();
        self.library.search = Search::default();
        if had_query {
            self.search_pages();
        }
    }

    fn search_pages(&mut self) {
        self.search_home();
        self.arrange_offline();
        self.arrange_collections();
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use crate::player::test_support::{ids, tracks};
    use crate::state::testing::{Bench, FakeSource};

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
