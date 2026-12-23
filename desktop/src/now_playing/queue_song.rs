//! A song in the queue: its cover, name and artist.

use rune::{El, col, row};

use super::Look;
use crate::music::Track;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::theme::{ROW_GAP, Theme};
use crate::ui::words::Lettering;

/// How rows of a list are drawn, kept for as long as the list is.
#[derive(Clone, Debug)]
pub struct RowLook {
    pub theme: Theme,
    pub scale: f32,
}

impl From<Look<'_>> for RowLook {
    fn from(look: Look<'_>) -> Self {
        Self {
            theme: look.theme.clone(),
            scale: look.scale,
        }
    }
}

pub fn show(state: &State, look: &RowLook, (track, cover_size): (&Track, f32)) -> El {
    let theme = &look.theme;
    let cover = state.cover_of(track, cover_size, look.scale);
    let artist = track.artist.as_ref();
    let words = col()
        .grow(1.0)
        .shrink()
        .child(theme.words(&track.title, Lettering::Name, Ink::Text))
        .children(artist.map(|artist| theme.words(artist, Lettering::Small, Ink::TextSecondary)));
    row()
        .w_full()
        .h_full()
        .items_center()
        .gap(ROW_GAP)
        .child(theme.artwork(cover.as_ref(), cover_size))
        .child(words)
}
