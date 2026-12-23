//! The order songs are shown in: one for saved songs, one for everything else.

use rune::El;

use crate::music::SortSelection;
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::ui::theme::Theme;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SortCard {
    #[default]
    Closed,
    Open,
}

impl SortCard {
    pub const fn close(&mut self) {
        *self = Self::Closed;
    }
}

impl State {
    fn sorts_saved_songs(&self) -> bool {
        self.navigation.tab() == Tab::Offline && self.navigation.route().is_none()
    }

    /// The order of the page that is open.
    pub fn sort_selection(&self) -> SortSelection {
        if self.sorts_saved_songs() {
            self.preferences.sort_offline
        } else {
            self.preferences.sort_online
        }
    }

    /// Opens the card with every order, for the button on the page.
    pub fn sort_button(&self, theme: &Theme) -> El {
        theme.sort_control(self.sort_selection(), |state: &mut Self, _| {
            state.library.sort_card = SortCard::Open;
        })
    }

    pub fn sort_overlay(&self, theme: &Theme) -> Option<El> {
        (self.library.sort_card == SortCard::Open).then(|| {
            theme.sort_card(
                self.sort_selection(),
                |state: &mut Self, selection, _| state.select_sort(selection),
                |state: &mut Self| state.library.sort_card.close(),
            )
        })
    }

    fn select_sort(&mut self, selection: SortSelection) {
        self.library.sort_card.close();
        if self.sorts_saved_songs() {
            self.prefer(|preferences| preferences.sort_offline = selection);
            self.arrange_offline();
        } else {
            self.prefer(|preferences| preferences.sort_online = selection);
            self.reload_home_songs();
            self.arrange_collections();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::{SortDirection, TrackSort};
    use crate::state::testing::Bench;

    #[test]
    fn keeps_the_order_of_saved_songs_apart() {
        // Given the saved songs with their orders open
        let mut bench = Bench::new();
        let before = bench.state.sort_selection();
        bench.state.select_tab(Tab::Offline);
        bench.state.library.sort_card = SortCard::Open;

        // When the longest songs are wanted first
        let longest = SortSelection {
            sort: TrackSort::Length,
            direction: SortDirection::Descending,
        };
        bench.state.select_sort(longest);

        // Then only saved songs are in that order, and the card has closed
        assert_eq!(bench.state.sort_selection(), longest);
        assert_eq!(bench.state.library.sort_card, SortCard::Closed);
        bench.state.select_tab(Tab::Home);
        assert_eq!(bench.state.sort_selection(), before);
    }
}
