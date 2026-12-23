//! How the saved songs look.

use rune::{El, col, el, row};

use super::LIST_KEY;
use crate::home::song_grid;
use crate::library::look::Look;
use crate::library::search::Search;
use crate::library::song_order::song_count;
use crate::player::QueueOrigin;
use crate::shell::navigation::SearchBar;
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::ui::button::{Button, IconButton};
use crate::ui::field::SearchField;
use crate::ui::message::{MessagePage, Mood};
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::{CARD_RADIUS, PAGE_MARGIN};
use crate::ui::words::Lettering;

const CARD_PADDING: f32 = 16.0;
const CONTROLS_HEIGHT: f32 = 56.0;
const CONTROLS_GAP: f32 = 8.0;

pub fn show(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    let title = Tab::Offline.label();
    let page = col().w_full().h_full();
    if state.saving.saved().is_empty() {
        let message = nothing_saved(look);
        return page
            .child(theme.title_header(title, []))
            .child(el().w_full().grow(1.0).shrink().min_h(0.0).child(message));
    }
    if state.navigation.search() == SearchBar::Open {
        let field = SearchField {
            query: state.library.search.edit(),
            placeholder: "Search songs",
        };
        return page
            .child(field.show(theme, &Search::ACTIONS))
            .child(songs(state, look));
    }
    let search = IconButton::new(Glyph::Search, "Search songs")
        .show(theme, |state: &mut State, tx| state.open_search(tx));
    page.child(theme.title_header(title, [search]))
        .child(summary(state, look))
        .child(controls(state, look))
        .child(songs(state, look))
}

fn nothing_saved(look: &Look) -> El {
    let browse = Button::primary("Browse songs").show(&look.theme, |state: &mut State, _| {
        state.select_tab(Tab::Home);
    });
    let message = MessagePage {
        title: "Nothing saved yet",
        message: "Download songs to play them without a connection.",
        mood: Mood::Beginning,
    };
    message.show(&look.theme, look.width, Some(browse))
}

fn songs(state: &State, look: &Look) -> El {
    if state.offline.songs().is_empty() {
        return look
            .theme
            .list_message("No songs found", "Check the spelling and try again.");
    }
    song_grid(state, look, (LIST_KEY, &QueueOrigin::Downloads), |_, _| {
        false
    })
}

/// How much is saved.
fn summary(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    let count = format!("{} downloaded", song_count(state.saving.saved().len()));
    let card = theme
        .surface(Material::Surface, CARD_RADIUS)
        .w_full()
        .padding(CARD_PADDING)
        .child(
            col()
                .gap(2.0)
                .child(theme.words(count, Lettering::Name, Ink::Text))
                .child(theme.words(
                    "These play without a connection.",
                    Lettering::Small,
                    Ink::TextSecondary,
                )),
        );
    el().w_full().px(PAGE_MARGIN).child(card)
}

fn controls(state: &State, look: &Look) -> El {
    let shuffle = Button::shuffle().availability(Availability::Ready).show(
        &look.theme,
        |state: &mut State, tx| {
            state.press_shuffle(&QueueOrigin::Downloads, tx);
        },
    );
    row()
        .w_full()
        .h(CONTROLS_HEIGHT)
        .mt(CONTROLS_GAP)
        .items_center()
        .justify_between()
        .px(PAGE_MARGIN)
        .child(state.sort_button(&look.theme))
        .child(shuffle)
}
