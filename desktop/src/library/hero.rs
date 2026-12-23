//! The top of an album or artist page.

use rune::{El, LoopSpec, Pixels, col, el, row};

use super::hero_words::title_lettering;
use super::look::Look;
use super::opened_page::OpenedPage;
use crate::shell::route::Route;
use crate::state::State;
use crate::ui::button::{Button, IconButton};
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::{PAGE_MARGIN, PRESS_SIZE, Theme};
use crate::ui::words::Lettering;

const PICTURE_SIZE: f32 = 212.0;
const COVER_RADIUS: f32 = 18.0;
/// How far the record is out of its sleeve, and how much smaller it is.
const RECORD_LEFT: f32 = 126.0;
const RECORD_INSET: f32 = 8.0;
const PORTRAIT_SIZE: f32 = 152.0;
const PICTURE_GAP: f32 = 28.0;
const BUTTON_GAP: f32 = 12.0;
const TOP_GAP: f32 = 6.0;
const BOTTOM_GAP: f32 = 22.0;
/// About a degree a second.
const TURN_SECONDS: f64 = 360.0;
pub const HERO_HEIGHT: f32 = TOP_GAP + PICTURE_SIZE + BOTTOM_GAP;

pub fn hero(state: &State, look: &Look, (page, title): (&OpenedPage, &str)) -> El {
    let theme = &look.theme;
    let is_playing = state.is_page_playing(&page.origin);
    let address = page.music().and_then(|music| music.picture.as_deref());
    let picture = look.cover(state, address, PICTURE_SIZE);
    let picture = if matches!(page.route, Route::Artist(_)) {
        portrait(theme, picture.as_ref())
    } else {
        sleeve(theme, picture.as_ref(), is_playing)
    };
    let has_songs = !page.shown.is_empty();
    let name = theme
        .paragraph(title, title_lettering(title, look.class), Ink::Text)
        .max_lines(2);
    let words = col()
        .grow(1.0)
        .shrink()
        .min_w(0.0)
        .child(theme.grained(name).role("heading").label(title))
        .child(
            theme
                .words(page.details(), Lettering::Lead, Ink::TextSecondary)
                .mt(4.0)
                .min_h(22.0),
        )
        .child(buttons(look, page, (title, is_playing, has_songs)));
    row()
        .w_full()
        .h(HERO_HEIGHT)
        .items_center()
        .gap(PICTURE_GAP)
        .pt(TOP_GAP)
        .pb(BOTTOM_GAP)
        .px(PAGE_MARGIN)
        .child(picture)
        .child(words)
}

fn buttons(
    look: &Look,
    page: &OpenedPage,
    (title, is_playing, has_songs): (&str, bool, bool),
) -> El {
    let availability = if has_songs {
        Availability::Ready
    } else {
        Availability::Disabled
    };
    let (word, glyph) = if is_playing {
        ("Pause", Glyph::Pause)
    } else {
        ("Play", Glyph::Play)
    };
    let (played, shuffled) = (page.origin.clone(), page.origin.clone());
    let play = Button::primary(word)
        .glyph(glyph)
        .availability(availability)
        .show(&look.theme, move |state: &mut State, _| {
            state.press_play(&played);
        });
    let shuffle = IconButton::new(Glyph::Shuffle, &format!("Shuffle {title}"))
        .size(PRESS_SIZE)
        .material(Material::Surface)
        .availability(availability)
        .show(&look.theme, move |state: &mut State, tx| {
            state.press_shuffle(&shuffled, tx);
        });
    row()
        .items_center()
        .gap(BUTTON_GAP)
        .mt(18.0)
        .child(
            play.key("play page")
                .label(format!("{word} {title}"))
                .focus_group_item(false),
        )
        .child(shuffle.focus_group_item(false))
}

/// Turns a record slowly while music plays.
pub fn turning(theme: &Theme, record: El, is_playing: bool) -> El {
    if is_playing {
        theme
            .motion
            .ambient(record, LoopSpec::rotation(TURN_SECONDS))
    } else {
        record
    }
}

/// A cover with its record half out, or only the record when there is no cover.
fn sleeve(theme: &Theme, cover: Option<&Pixels>, is_playing: bool) -> El {
    let Some(cover) = cover else {
        let record = theme.record_disc(PICTURE_SIZE, None);
        return turning(theme, record, is_playing);
    };
    let record_size = RECORD_INSET.mul_add(-2.0, PICTURE_SIZE);
    let record = theme.record_disc(record_size, Some(cover));
    el().size(RECORD_LEFT + record_size, PICTURE_SIZE)
        .child(turning(theme, record, is_playing).absolute(RECORD_LEFT, RECORD_INSET))
        .child(
            theme
                .surface(Material::Raised, COVER_RADIUS)
                .absolute(0.0, 0.0)
                .size(PICTURE_SIZE, PICTURE_SIZE)
                .shadow(8.0, 26.0, theme.color(Ink::Shadow))
                .child(theme.rounded_artwork(Some(cover), (PICTURE_SIZE, COVER_RADIUS))),
        )
}

fn portrait(theme: &Theme, picture: Option<&Pixels>) -> El {
    match picture {
        Some(_) => theme.record_with_label(PICTURE_SIZE, PORTRAIT_SIZE, picture),
        None => theme.record_disc(PICTURE_SIZE, None),
    }
}
