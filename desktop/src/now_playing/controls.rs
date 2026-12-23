//! The row of buttons under the song: mode, previous, play, next and the sleep timer.

use rune::{El, el, row};

use super::Look;
use super::play_disc::PlayDisc;
use crate::player::PlaybackMode;
use crate::player::Player;
use crate::sleep_timer_menu;
use crate::state::State;
use crate::ui::button::IconButton;
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::PRESS_SIZE;

/// How large the buttons are, which differs between the panel and the full player.
#[derive(Clone, Copy, Debug)]
pub struct ControlSizes {
    pub width: f32,
    pub disc: f32,
    pub skip: f32,
    pub side: f32,
}

impl ControlSizes {
    pub const FULL: Self = Self {
        width: 400.0,
        disc: 88.0,
        skip: 42.0,
        side: 26.0,
    };
    pub const PANEL: Self = Self {
        width: 286.0,
        disc: 68.0,
        skip: 34.0,
        side: 24.0,
    };
}

pub fn show(state: &State, look: Look<'_>, sizes: ControlSizes) -> El {
    row()
        .w(sizes.width)
        .h(sizes.disc)
        .items_center()
        .justify_between()
        .child(mode_button(state, look, sizes))
        .child(previous_button(state, look, sizes.skip))
        .child(PlayDisc::of_size(sizes.disc).show(state, look))
        .child(next_button(state, look, sizes.skip))
        .child(sleep_timer_menu::button(state, look, sizes.side))
}

fn mode_button(state: &State, look: Look<'_>, sizes: ControlSizes) -> El {
    let mode = state.playback.player().mode();
    let (glyph, label) = match mode {
        PlaybackMode::Normal => (Glyph::Shuffle, "Shuffle off"),
        PlaybackMode::Shuffle => (Glyph::Shuffle, "Shuffle on"),
        PlaybackMode::Repeat => (Glyph::RepeatOne, "Repeat current track"),
    };
    let button = IconButton::new(glyph, label).glyph_size(sizes.side);
    let button = if mode == PlaybackMode::Normal {
        button.ink(Ink::TextSecondary)
    } else {
        button.material(Material::Play).ink(Ink::OnSun)
    };
    button
        .show(look.theme, |state: &mut State, _| {
            state.cycle_playback_mode();
        })
        .key("playback mode")
}

const fn skip_availability(can_skip: bool) -> Availability {
    if can_skip {
        Availability::Ready
    } else {
        Availability::Disabled
    }
}

fn previous_button(state: &State, look: Look<'_>, size: f32) -> El {
    let glyph = look
        .theme
        .glyph(Glyph::Next, size, Ink::Text)
        .scale_xy(-1.0, 1.0);
    let area = PRESS_SIZE.max(size + 8.0);
    look.theme
        .pressable(
            el().size(area, area)
                .radius(area / 2.0)
                .center()
                .child(glyph),
            skip_availability(state.playback.player().has_previous()),
            |state: &mut State, _| state.play(Player::previous),
        )
        .key("Previous track")
        .label("Previous track")
        .help("Previous track")
}

pub fn next_button(state: &State, look: Look<'_>, size: f32) -> El {
    IconButton::new(Glyph::Next, "Next track")
        .glyph_size(size)
        .size(PRESS_SIZE.max(size + 8.0))
        .availability(skip_availability(state.playback.player().has_next()))
        .show(look.theme, |state: &mut State, _| {
            state.play(Player::next);
        })
}
