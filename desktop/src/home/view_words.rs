//! The large words that choose between songs, albums and artists, and their small form while
//! searching.

use rune::{El, row};

use super::texts::{VIEWS, view_name};
use crate::preferences::LibraryView;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::surface::Availability;
use crate::ui::theme::{PAGE_MARGIN, TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const WORD_GAP: f32 = 22.0;
const OTHER_WORD_OPACITY: f32 = 0.6;
const CHIP_ROW_HEIGHT: f32 = 52.0;
const CHIP_HEIGHT: f32 = 36.0;
const CHIP_PADDING: f32 = 16.0;

pub fn view_words(theme: &Theme, current: LibraryView) -> El {
    let words = VIEWS.into_iter().map(|view| {
        let is_current = view == current;
        let (ink, opacity) = if is_current {
            (Ink::Text, 1.0)
        } else {
            (Ink::TextSecondary, OTHER_WORD_OPACITY)
        };
        let word = theme.grained(theme.whole_words(view_name(view), Lettering::Title, ink));
        choice(theme, word.opacity(opacity), (view, is_current))
    });
    row()
        .items_center()
        .gap(WORD_GAP)
        .role("tablist")
        .children(words)
}

pub fn view_chips(theme: &Theme, current: LibraryView) -> El {
    let chips = VIEWS.into_iter().map(|view| {
        let is_current = view == current;
        let (material, ink) = if is_current {
            (Material::Primary, Ink::OnAccent)
        } else {
            (Material::Raised, Ink::Text)
        };
        let chip = theme
            .surface(material, CHIP_HEIGHT / 2.0)
            .h(CHIP_HEIGHT)
            .items_center()
            .px(CHIP_PADDING)
            .child(theme.whole_words(view_name(view), Lettering::SmallBold, ink));
        choice(theme, chip, (view, is_current))
    });
    row()
        .w_full()
        .h(CHIP_ROW_HEIGHT)
        .items_center()
        .gap(TIGHT_GAP)
        .px(PAGE_MARGIN)
        .role("tablist")
        .children(chips)
}

fn choice(theme: &Theme, element: El, (view, is_current): (LibraryView, bool)) -> El {
    theme
        .pressable(element, Availability::Ready, move |state: &mut State, _| {
            state.select_view(view);
        })
        .key(view_name(view))
        .role("tab")
        .label(view_name(view))
        .a11y_selected(is_current)
}
