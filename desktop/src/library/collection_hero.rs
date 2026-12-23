//! The top of a playlist or the favorites.

use rune::{El, col, el, row};

use super::hero::turning;
use super::hero_words::title_lettering;
use super::look::Look;
use super::opened_page::OpenedPage;
use super::song_order::song_count;
use crate::shell::route::Route;
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;
use crate::ui::theme::PAGE_MARGIN;
use crate::ui::words::Lettering;

const RECORD_SIZE: f32 = 212.0;
const TITLE_HEIGHT: f32 = 200.0;
const CONTROLS_HEIGHT: f32 = 72.0;
const HEART_SIZE: f32 = 34.0;
const WORDS_GAP: f32 = 6.0;
const CONTROL_GAP: f32 = 10.0;
pub const COLLECTION_HERO_HEIGHT: f32 = TITLE_HEIGHT + CONTROLS_HEIGHT;

pub fn collection_hero(state: &State, look: &Look, (page, title): (&OpenedPage, &str)) -> El {
    let theme = &look.theme;
    let is_playing = state.is_page_playing(&page.origin);
    let first = page.shown.first();
    let address = first.and_then(|track| track.artwork_url.as_deref());
    let cover = look.cover(state, address, RECORD_SIZE);
    let record = theme.record_disc(RECORD_SIZE, cover.as_ref());
    let record =
        turning(theme, record, is_playing).absolute(look.width - PAGE_MARGIN - RECORD_SIZE, 0.0);
    let heart = matches!(page.route, Route::Favorites(_))
        .then(|| theme.glyph(Glyph::FavoriteFilled, HEART_SIZE, Ink::Liked));
    let name = theme
        .paragraph(title, title_lettering(title, look.class), Ink::Text)
        .max_lines(3);
    let words = col()
        .absolute(PAGE_MARGIN, 0.0)
        .w(look.width - RECORD_SIZE - PAGE_MARGIN * 3.0)
        .h(TITLE_HEIGHT)
        .justify_end()
        .items_start()
        .gap(WORDS_GAP)
        .children(heart)
        .child(theme.grained(name).role("heading").label(title));
    col()
        .w_full()
        .h(COLLECTION_HERO_HEIGHT)
        .child(el().w_full().h(TITLE_HEIGHT).child(record).child(words))
        .child(controls(state, look, (page, is_playing)))
}

fn controls(state: &State, look: &Look, (page, is_playing): (&OpenedPage, bool)) -> El {
    let theme = &look.theme;
    let availability = if page.shown.is_empty() {
        Availability::Disabled
    } else {
        Availability::Ready
    };
    let count = page
        .music()
        .map(|_| song_count(page.shown.len()))
        .unwrap_or_default();
    let (word, glyph) = if is_playing {
        ("Pause", Glyph::Pause)
    } else {
        ("Play", Glyph::Play)
    };
    let (played, shuffled) = (page.origin.clone(), page.origin.clone());
    let shuffle = Button::shuffle()
        .look(ButtonLook::Quiet)
        .availability(availability)
        .show(theme, move |state: &mut State, tx| {
            state.press_shuffle(&shuffled, tx);
        });
    let play = Button::primary(word)
        .size(ButtonSize::Medium)
        .glyph(glyph)
        .availability(availability)
        .show(theme, move |state: &mut State, _| {
            state.press_play(&played);
        });
    row()
        .w_full()
        .h(CONTROLS_HEIGHT)
        .items_center()
        .gap(CONTROL_GAP)
        .px(PAGE_MARGIN)
        .child(state.sort_button(theme).focus_group_item(false))
        .child(
            theme
                .words(count, Lettering::Small, Ink::TextSecondary)
                .grow(1.0),
        )
        .child(shuffle.focus_group_item(false))
        .child(play.key("play page").focus_group_item(false))
}
