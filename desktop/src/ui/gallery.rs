//! Every component in every state, to look at in pictures of the app. Debug builds only.

mod panes;

use rune::{El, ScrollSpec, TextEdit, col, row};

use super::choice::SwitchState;
use super::field::FieldState;
use super::palette::{Ink, PaletteName, ThemePreference};
use super::slider::Share;
use super::theme::{PAGE_MARGIN, Theme};
use super::words::Lettering;
use crate::music::track::{SortDirection, SortSelection, TrackSort};
use crate::shell::layout::PlayerPresence;
use crate::state::State;

const PANE_GAP: f32 = 28.0;
const SAMPLE_GAP: f32 = 14.0;

/// One page of the gallery.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pane {
    Buttons,
    Fields,
    Settings,
    Records,
    Words,
    Loading,
    ListMessage,
    Beginning,
    Failure,
    Search,
    Notice,
    Menu,
    SortCard,
    Dialog,
    Player,
}

/// What the samples in the gallery hold.
#[derive(Debug)]
pub struct Gallery {
    pub pane: Pane,
    pub switch: SwitchState,
    pub volume: Share,
    pub sort: SortSelection,
    pub address: FieldState,
    pub password: FieldState,
    pub query: TextEdit,
}

impl Gallery {
    fn new(pane: Pane) -> Self {
        Self {
            pane,
            switch: SwitchState::On,
            volume: Share::new(0.62),
            sort: SortSelection {
                sort: TrackSort::Date,
                direction: SortDirection::Descending,
            },
            address: FieldState::new("music.example.org"),
            password: FieldState::new("moonlight"),
            query: TextEdit::new("blue"),
        }
    }
}

/// The name of a picture to take, and what it shows.
pub type Scene = (&'static str, fn(&mut State));

fn open(state: &mut State, pane: Pane, palette: PaletteName) {
    state.appearance.preference = ThemePreference::Named(palette);
    state.gallery = Some(Gallery::new(pane));
}

macro_rules! scenes {
    ($($name:literal => $pane:ident,)+) => {
        &[
            ("sunset", |state| state.appearance.preference = ThemePreference::Named(PaletteName::Sunset)),
            ("dusk", |state| state.appearance.preference = ThemePreference::Named(PaletteName::Dusk)),
            ("night", |state| state.appearance.preference = ThemePreference::Named(PaletteName::Night)),
            $(
                (concat!($name, "-sunset"), |state| open(state, Pane::$pane, PaletteName::Sunset)),
                (concat!($name, "-dusk"), |state| open(state, Pane::$pane, PaletteName::Dusk)),
                (concat!($name, "-night"), |state| open(state, Pane::$pane, PaletteName::Night)),
            )+
        ]
    };
}

/// For `--scene`: the empty app in each palette, and every pane in each.
pub static SCENES: &[Scene] = scenes! {
    "buttons" => Buttons,
    "fields" => Fields,
    "settings" => Settings,
    "records" => Records,
    "words" => Words,
    "loading" => Loading,
    "list-message" => ListMessage,
    "beginning" => Beginning,
    "failure" => Failure,
    "search" => Search,
    "notice" => Notice,
    "menu" => Menu,
    "sort-card" => SortCard,
    "dialog" => Dialog,
    "player" => Player,
};

/// What a pane puts in the shell.
pub struct Exhibit {
    pub page: El,
    pub player: Option<El>,
    pub notice: Option<El>,
    pub overlay: Option<El>,
}

impl Gallery {
    pub fn player_presence(&self) -> PlayerPresence {
        if self.pane == Pane::Player {
            PlayerPresence::Shown
        } else {
            PlayerPresence::Hidden
        }
    }

    pub fn show(&self, theme: &Theme, page_width: f32) -> Exhibit {
        let mut overlay = None;
        let mut notice = None;
        let mut player = None;
        let page = match self.pane {
            Pane::Buttons => scrolling(panes::buttons(theme)),
            Pane::Fields => scrolling(self.fields(theme)),
            Pane::Settings => scrolling(self.settings(theme)),
            Pane::Records => scrolling(panes::records(theme)),
            Pane::Words => scrolling(panes::words(theme)),
            Pane::Loading => col()
                .w_full()
                .child(theme.title_header("Library", []))
                .child(theme.loading_rows()),
            Pane::ListMessage => theme.list_message(
                "No songs match “blue moon”",
                "Check the spelling, or search for the artist or album instead.",
            ),
            Pane::Beginning => panes::beginning(theme, page_width),
            Pane::Failure => panes::failure(theme, page_width),
            Pane::Search => col()
                .w_full()
                .child(self.search(theme))
                .child(theme.loading_rows()),
            Pane::Notice => {
                notice = panes::shown_notice(theme);
                scrolling(panes::buttons(theme))
            }
            Pane::Menu => {
                overlay = Some(panes::menu(theme));
                scrolling(panes::buttons(theme))
            }
            Pane::SortCard => {
                overlay = Some(theme.sort_card(
                    self.sort,
                    |state: &mut State, sort, _| panes::gallery_of(state).sort = sort,
                    |state| state.gallery = None,
                ));
                scrolling(self.settings(theme))
            }
            Pane::Dialog => {
                overlay = Some(self.dialog(theme));
                scrolling(panes::buttons(theme))
            }
            Pane::Player => {
                player = Some(panes::player_place(theme));
                notice = panes::shown_notice(theme);
                theme.loading_rows()
            }
        };
        Exhibit {
            page,
            player,
            notice,
            overlay,
        }
    }
}

fn scrolling(content: El) -> El {
    col()
        .key("gallery")
        .w_full()
        .h_full()
        .scroll(ScrollSpec::default())
        .child(content.w_full().gap(PANE_GAP).padding(PAGE_MARGIN))
}

/// A few samples side by side under their name.
fn shelf(theme: &Theme, name: &str, samples: impl IntoIterator<Item = El>) -> El {
    col()
        .w_full()
        .gap(SAMPLE_GAP)
        .child(theme.words(name, Lettering::Section, Ink::Text))
        .child(
            row()
                .w_full()
                .flex_wrap()
                .items_center()
                .gap(SAMPLE_GAP)
                .children(samples),
        )
}

#[cfg(test)]
mod tests;
