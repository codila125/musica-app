//! A song in the queue: its cover, name and artist.

use rune::{El, row};

use super::{Look, song_title};
use crate::music::Track;
use crate::state::State;
use crate::ui::theme::{ROW_GAP, Theme};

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
    row()
        .w_full()
        .h_full()
        .items_center()
        .gap(ROW_GAP)
        .child(theme.artwork(cover.as_ref(), cover_size))
        .child(song_title::small(theme, track))
}
