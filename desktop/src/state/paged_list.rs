//! A list that loads one page at a time while the listener scrolls.

use crate::music::SourceError;
use crate::state::State;

/// How many entries are asked for at once.
pub const PAGE_SIZE: usize = 50;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Loading {
    #[default]
    Idle,
    /// The first page is on its way.
    First,
    /// The next page is on its way.
    More,
    Failed(SourceError),
}

#[derive(Clone, Debug)]
pub struct PagedList<T> {
    items: Vec<T>,
    loading: Loading,
    has_more: bool,
    /// Counts restarts, so a page that arrives after one is dropped.
    generation: u32,
}

impl<T> Default for PagedList<T> {
    fn default() -> Self {
        Self {
            items: Vec::new(),
            loading: Loading::Idle,
            has_more: false,
            generation: 0,
        }
    }
}

/// What stays on screen while the first page loads again.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Restart {
    /// The list shows something else now, so what is there goes at once.
    Clearing,
    /// The same list with another search: what is there stays until the answer comes.
    Keeping,
}

/// Finds a list in the state; `None` once its page has closed.
pub type ListIn<T> = fn(&mut State) -> Option<&mut PagedList<T>>;

/// How a page loads and where its list lives in the state.
pub struct PageLoad<T, L> {
    pub list: ListIn<T>,
    /// Loads up to [`PAGE_SIZE`] entries from an offset, on a worker thread.
    pub load: L,
    /// Runs once the page is in the list.
    pub then: fn(&mut State),
}

impl<T> PagedList<T> {
    pub fn items(&self) -> &[T] {
        &self.items
    }

    pub const fn loading(&self) -> Loading {
        self.loading
    }

    pub const fn has_more(&self) -> bool {
        self.has_more
    }

    /// Whether the first page has arrived and there is nothing in it.
    pub const fn is_empty(&self) -> bool {
        self.items.is_empty() && matches!(self.loading, Loading::Idle)
    }

    /// Forgets the entries. A page that is still on its way is dropped when it arrives.
    pub fn clear(&mut self) {
        self.begin(Restart::Clearing);
        self.loading = Loading::Idle;
    }

    /// Lets the page after the last one be asked for again, once it has failed.
    pub const fn allow_retry(&mut self) {
        if matches!(self.loading, Loading::Failed(_)) {
            self.loading = Loading::Idle;
        }
    }

    /// A list that is already there, for pictures of the app.
    #[cfg(debug_assertions)]
    pub fn of(items: Vec<T>) -> Self {
        Self {
            items,
            ..Self::default()
        }
    }

    fn begin(&mut self, restart: Restart) -> u32 {
        if restart == Restart::Clearing {
            self.items.clear();
        }
        self.generation += 1;
        self.has_more = false;
        self.loading = Loading::First;
        self.generation
    }

    fn begin_more(&mut self) -> Option<(u32, usize)> {
        if self.loading != Loading::Idle || !self.has_more {
            return None;
        }
        self.loading = Loading::More;
        Some((self.generation, self.items.len()))
    }

    /// Returns whether the answer belonged to this list as it is now.
    fn finish(&mut self, generation: u32, answer: Result<Vec<T>, SourceError>) -> bool {
        if generation != self.generation {
            return false;
        }
        let is_first = self.loading == Loading::First;
        match answer {
            Ok(page) => {
                self.has_more = page.len() == PAGE_SIZE;
                self.loading = Loading::Idle;
                if is_first {
                    self.items = page;
                } else {
                    self.items.extend(page);
                }
            }
            Err(error) => {
                log::warn!("a page did not load: {error}");
                self.loading = Loading::Failed(error);
                if is_first {
                    self.items.clear();
                }
            }
        }
        true
    }
}

impl State {
    /// Loads a list from its first page.
    pub fn load_first<T: Send + 'static>(
        &mut self,
        restart: Restart,
        page: PageLoad<T, impl FnOnce(usize) -> Result<Vec<T>, SourceError> + Send + 'static>,
    ) {
        if let Some(list) = (page.list)(self) {
            let generation = list.begin(restart);
            self.fetch_page(page, (generation, 0));
        }
    }

    /// Loads the next page, unless one is on its way, the last one failed, or this is the end.
    pub fn load_more<T: Send + 'static>(
        &mut self,
        page: PageLoad<T, impl FnOnce(usize) -> Result<Vec<T>, SourceError> + Send + 'static>,
    ) {
        if let Some(at) = (page.list)(self).and_then(PagedList::begin_more) {
            self.fetch_page(page, at);
        }
    }

    fn fetch_page<T: Send + 'static>(
        &self,
        page: PageLoad<T, impl FnOnce(usize) -> Result<Vec<T>, SourceError> + Send + 'static>,
        (generation, offset): (u32, usize),
    ) {
        let PageLoad { list, load, then } = page;
        self.executor.run(
            move || load(offset),
            move |state, answer, _| {
                let is_current = list(state).is_some_and(|list| list.finish(generation, answer));
                if is_current {
                    then(state);
                }
            },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn full_page() -> Vec<usize> {
        (0..PAGE_SIZE).collect()
    }

    #[test]
    fn appends_the_next_page_until_a_short_one() {
        // Given a list with one full page
        let mut list = PagedList::default();
        let generation = list.begin(Restart::Clearing);
        list.finish(generation, Ok(full_page()));

        // When the next page is short
        let (generation, offset) = list.begin_more().unwrap();
        list.finish(generation, Ok(vec![99]));

        // Then it is added at the end and nothing more is asked for
        assert_eq!(offset, PAGE_SIZE);
        assert_eq!(list.items().last(), Some(&99));
        assert_eq!(list.begin_more(), None);
    }

    #[test]
    fn drops_a_page_that_arrives_after_a_restart() {
        // Given a list that restarted while a page was on its way
        let mut list = PagedList::default();
        let old = list.begin(Restart::Clearing);
        list.begin(Restart::Clearing);

        // When the old page arrives
        let is_current = list.finish(old, Ok(vec![1]));

        // Then it is ignored and the list still loads
        assert!(!is_current && list.items().is_empty());
        assert_eq!(list.loading(), Loading::First);
    }

    #[test]
    fn keeps_what_is_shown_while_a_search_loads() {
        // Given a list with entries
        let mut list = PagedList::default();
        let generation = list.begin(Restart::Clearing);
        list.finish(generation, Ok(vec![1, 2]));

        // When it loads again for a search
        list.begin(Restart::Keeping);

        // Then the entries stay until the answer comes
        assert_eq!(list.items(), [1, 2]);
    }

    #[test]
    fn keeps_the_loaded_pages_when_a_later_one_fails() {
        // Given a list whose next page is on its way
        let mut list = PagedList::default();
        let generation = list.begin(Restart::Clearing);
        list.finish(generation, Ok(full_page()));
        list.begin_more();

        // When that page fails
        list.finish(generation, Err(SourceError::Unreachable));

        // Then the first page is still there beside the failure
        assert_eq!(list.items().len(), PAGE_SIZE);
        assert_eq!(list.loading(), Loading::Failed(SourceError::Unreachable));
    }

    #[test]
    fn asks_for_a_failed_page_again() {
        // Given a list whose second page failed
        let mut list = PagedList::default();
        let generation = list.begin(Restart::Clearing);
        list.finish(generation, Ok(full_page()));
        list.begin_more();
        list.finish(generation, Err(SourceError::Unreachable));

        // When the listener wants to try again
        list.allow_retry();

        // Then the same page is asked for
        assert_eq!(list.begin_more(), Some((generation, PAGE_SIZE)));
    }

    #[test]
    fn stays_empty_when_a_page_arrives_after_it_was_cleared() {
        // Given a list that was cleared while a page was on its way
        let mut list = PagedList::default();
        let generation = list.begin(Restart::Clearing);
        list.clear();

        // When the page arrives
        list.finish(generation, Ok(vec![1]));

        // Then the list is still empty
        assert!(list.is_empty());
    }
}
