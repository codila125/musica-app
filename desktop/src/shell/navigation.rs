//! Where the listener is, and the way back.

use super::tabs::Tab;

/// The open tab, and the pages opened from each tab's first page.
///
/// Every tab keeps its own pages, so going to another tab and back loses nothing.
#[derive(Clone, Debug)]
pub struct Navigation<Route> {
    tab: Tab,
    opened: [Vec<Route>; Tab::ALL.len()],
    search: SearchBar,
    /// Counts changes of tab, so the sun and icons only move after the first one.
    moves: u32,
    /// Counts changes of page, so each one arrives anew.
    turns: u32,
}

/// Whether the search field has taken the page header's place.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SearchBar {
    #[default]
    Closed,
    Open,
}

impl<Route> Default for Navigation<Route> {
    fn default() -> Self {
        Self {
            tab: Tab::default(),
            opened: Tab::ALL.map(|_| Vec::new()),
            search: SearchBar::default(),
            moves: 0,
            turns: 0,
        }
    }
}

impl<Route> Navigation<Route> {
    pub const fn tab(&self) -> Tab {
        self.tab
    }

    pub const fn search(&self) -> SearchBar {
        self.search
    }

    pub const fn moves(&self) -> u32 {
        self.moves
    }

    pub const fn turns(&self) -> u32 {
        self.turns
    }

    /// The page opened from the tab's first page, if any.
    pub fn route(&self) -> Option<&Route> {
        self.pages().last()
    }

    /// Every page that is open, in any tab.
    pub fn routes(&self) -> impl Iterator<Item = &Route> {
        self.opened.iter().flatten()
    }

    /// Closes the pages that can no longer be shown, in every tab.
    pub fn keep_pages(&mut self, should_keep: impl Fn(&Route) -> bool) {
        let before = self.pages().len();
        for pages in &mut self.opened {
            pages.retain(&should_keep);
        }
        if self.pages().len() != before {
            self.turn_page();
        }
    }

    /// Goes to a tab as it was left. The tab that is open already returns to its first page.
    pub fn select_tab(&mut self, tab: Tab) {
        if tab == self.tab {
            if self.pages().is_empty() && self.search == SearchBar::Closed {
                return;
            }
            self.pages_mut().clear();
        } else {
            self.tab = tab;
            self.moves += 1;
        }
        self.turn_page();
    }

    pub fn open(&mut self, route: Route) {
        self.pages_mut().push(route);
        self.turn_page();
    }

    /// Leaves the search, or else the page. Returns whether there was anything to leave.
    pub fn go_back(&mut self) -> bool {
        if self.search == SearchBar::Open {
            self.search = SearchBar::Closed;
            return true;
        }
        if self.pages_mut().pop().is_none() {
            return false;
        }
        self.turn_page();
        true
    }

    /// Opens the search of this page, or of Home from a page without songs to search.
    /// `is_searchable` tells it of a page opened from a tab's first one.
    pub fn open_search(&mut self, is_searchable: impl FnOnce(&Route) -> bool) {
        let has_search = self
            .route()
            .map_or(matches!(self.tab, Tab::Home | Tab::Offline), is_searchable);
        if !has_search {
            self.select_tab(Tab::Home);
            if !self.pages().is_empty() {
                self.select_tab(Tab::Home);
            }
        }
        self.search = SearchBar::Open;
    }

    pub const fn close_search(&mut self) {
        self.search = SearchBar::Closed;
    }

    const fn turn_page(&mut self) {
        self.search = SearchBar::Closed;
        self.turns += 1;
    }

    const fn pages(&self) -> &Vec<Route> {
        let [home, offline, playlists, settings] = &self.opened;
        match self.tab {
            Tab::Home => home,
            Tab::Offline => offline,
            Tab::Playlists => playlists,
            Tab::Settings => settings,
        }
    }

    const fn pages_mut(&mut self) -> &mut Vec<Route> {
        let [home, offline, playlists, settings] = &mut self.opened;
        match self.tab {
            Tab::Home => home,
            Tab::Offline => offline,
            Tab::Playlists => playlists,
            Tab::Settings => settings,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type AlbumName = &'static str;

    fn opened(pages: &[AlbumName]) -> Navigation<AlbumName> {
        let mut navigation = Navigation::default();
        for &page in pages {
            navigation.open(page);
        }
        navigation
    }

    #[test]
    fn goes_back_the_way_it_came() {
        // Given two pages opened one from the other
        let mut navigation = opened(&["Low", "Heroes"]);

        // When the listener goes back until nothing is left
        let went_back = [(); 3].map(|()| navigation.go_back());

        // Then it stops at the tab's first page
        assert_eq!(went_back, [true, true, false]);
        assert_eq!(navigation.route(), None);
    }

    #[test]
    fn keeps_the_pages_of_the_tab_it_leaves() {
        // Given a page opened from Home
        let mut navigation = opened(&["Low"]);

        // When another tab is visited for a moment
        navigation.select_tab(Tab::Settings);
        let on_settings = navigation.route().copied();
        navigation.select_tab(Tab::Home);

        // Then the page is still open, and only on Home
        assert_eq!(on_settings, None);
        assert_eq!(navigation.route(), Some(&"Low"));
    }

    #[test]
    fn returns_to_the_first_page_when_the_open_tab_is_pressed() {
        // Given two pages opened from Home
        let mut navigation = opened(&["Low", "Heroes"]);

        // When Home is pressed again
        navigation.select_tab(Tab::Home);

        // Then its first page shows, and the sun has not moved
        assert_eq!(navigation.route(), None);
        assert_eq!(navigation.moves(), 0);
    }

    #[test]
    fn turns_no_page_when_nothing_changes() {
        // Given Home as it opens
        let mut navigation = opened(&[]);

        // When Home is pressed
        navigation.select_tab(Tab::Home);

        // Then the page does not arrive a second time
        assert_eq!(navigation.turns(), 0);
    }

    #[test]
    fn closes_the_pages_that_are_gone_in_every_tab() {
        // Given pages open in two tabs
        let mut navigation = opened(&["Low", "Heroes"]);
        navigation.select_tab(Tab::Playlists);
        navigation.open("Morning");

        // When only one of them can still be shown
        navigation.keep_pages(|page| *page == "Low");

        // Then the others are closed, and the open tab arrives at its first page
        assert_eq!(navigation.routes().collect::<Vec<_>>(), [&"Low"]);
        assert_eq!((navigation.route(), navigation.turns()), (None, 5));
    }

    #[test]
    fn leaves_the_search_before_the_page() {
        // Given a search open on a playlist
        let mut navigation = opened(&[]);
        navigation.select_tab(Tab::Playlists);
        navigation.open("Morning");
        navigation.open_search(|_| true);

        // When the listener goes back
        navigation.go_back();

        // Then the playlist is still there without its search
        assert_eq!(navigation.search(), SearchBar::Closed);
        assert_eq!(navigation.route(), Some(&"Morning"));
    }

    #[test]
    fn searches_at_home_from_a_page_without_a_search() {
        // Given the settings, with an album left open at Home
        let mut navigation = opened(&["Low"]);
        navigation.select_tab(Tab::Settings);

        // When the search is asked for
        navigation.open_search(|_| true);

        // Then Home's first page opens with its search
        assert_eq!((navigation.tab(), navigation.route()), (Tab::Home, None));
        assert_eq!(navigation.search(), SearchBar::Open);
    }
}
