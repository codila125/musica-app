//! The song's name, its artist and the heart.

use std::sync::Arc;

use rune::{El, col, row};

use super::{Look, like_button};
use crate::music::Track;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::theme::{ROW_GAP, Theme};
use crate::ui::words::Lettering;

pub fn show(state: &State, look: Look<'_>, (track, title): (&Arc<Track>, Lettering)) -> El {
    let theme = look.theme;
    let artist = track.artist.as_ref();
    let words = col()
        .grow(1.0)
        .shrink()
        .child(
            theme
                .words(&track.title, title, Ink::Text)
                .role("heading")
                .key(format!("title of {}", track.id)),
        )
        .children(artist.map(|artist| {
            theme
                .words(artist, Lettering::Default, Ink::TextSecondary)
                .mt(3.0)
        }));
    row()
        .w_full()
        .items_center()
        .gap(ROW_GAP)
        .child(words)
        .child(like_button::show(state, look, (track, HEART_SIZE)))
}

/// The name over the artist, where the song is one of many or the player is small.
pub fn small(theme: &Theme, track: &Track) -> El {
    let artist = track.artist.as_ref();
    col()
        .grow(1.0)
        .shrink()
        .child(theme.words(&track.title, Lettering::Name, Ink::Text))
        .children(artist.map(|artist| theme.words(artist, Lettering::Small, Ink::TextSecondary)))
}

const HEART_SIZE: f32 = 27.0;
