//! Lyrics, Queue and Download, side by side.

use std::sync::Arc;

use rune::{El, col, row};

use super::{Look, Panel, Stage};
use crate::music::Track;
use crate::state::State;
use crate::state::saving::SaveStatus;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;

const WIDEST_PILL: f32 = 150.0;

/// The full player has room for whole words; the panel at the side does not.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PillRoom {
    Wide,
    Tight,
}

pub fn show(state: &State, look: Look<'_>, (track, room): (&Arc<Track>, PillRoom)) -> El {
    let gap = match room {
        PillRoom::Wide => 10.0,
        PillRoom::Tight => 8.0,
    };
    row()
        .w_full()
        .justify_center()
        .gap(gap)
        .child(panel_pill(state, look, Panel::Lyrics))
        .child(panel_pill(state, look, Panel::Queue))
        .children(download_pill(state, look, (track, room)))
}

fn panel_pill(state: &State, look: Look<'_>, panel: Panel) -> El {
    let is_open = state.now_playing.stage == Stage::Full(Some(panel));
    let (glyph, text, label) = match (panel, is_open) {
        (Panel::Lyrics, false) => (Glyph::Lyrics, "Lyrics", "Show lyrics"),
        (Panel::Lyrics, true) => (Glyph::Lyrics, "Lyrics", "Hide lyrics"),
        (Panel::Queue, false) => (Glyph::QueueMusic, "Queue", "Open Up Next"),
        (Panel::Queue, true) => (Glyph::QueueMusic, "Queue", "Hide Up Next"),
    };
    let look_of_pill = if is_open {
        ButtonLook::Primary
    } else {
        ButtonLook::Quiet
    };
    let pill = Button::new(text)
        .glyph(glyph)
        .look(look_of_pill)
        .size(ButtonSize::Pill)
        .show(look.theme, move |state: &mut State, tx| {
            state.toggle_panel(panel, tx);
        });
    share(pill.label(label).expanded(is_open))
}

fn download_pill(
    state: &State,
    look: Look<'_>,
    (track, room): (&Arc<Track>, PillRoom),
) -> Option<El> {
    let text = match room {
        PillRoom::Wide => "Download",
        PillRoom::Tight => "Save",
    };
    let pill = |text| Button::new(text).size(ButtonSize::Pill);
    let track = Arc::clone(track);
    let save = move |state: &mut State, _: &mut rune::Tx| state.save_track(&track);
    let theme = look.theme;
    let pill = match state
        .saving
        .status(state.playback.player().current_track()?)
    {
        SaveStatus::NotNeeded => return None,
        SaveStatus::NotSaved => pill(text)
            .glyph(Glyph::Download)
            .show(theme, save)
            .label("Download track"),
        SaveStatus::Saving => pill(text)
            .glyph(Glyph::Download)
            .availability(Availability::Busy)
            .show(theme, save)
            .label("Downloading track"),
        SaveStatus::Saved => pill("Saved")
            .glyph(Glyph::DownloadDone)
            .sign(theme)
            .label("Downloaded"),
    };
    Some(share(pill))
}

/// Every pill is as wide as the others.
fn share(pill: El) -> El {
    col()
        .w(0.0)
        .grow(1.0)
        .max_w(WIDEST_PILL)
        .child(pill.w_full())
}
