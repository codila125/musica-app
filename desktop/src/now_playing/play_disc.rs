//! The round button that plays and pauses.

use std::time::Duration;

use rune::{El, Transition, el};

use super::Look;
use crate::player::Player;
use crate::state::State;
use crate::ui::motion::{Motion, arrive};
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;

const GLYPH_RATIO: f32 = 0.51;
const SWAP: Duration = Duration::from_millis(180);
const SWAP_SCALE: f32 = 0.6;

/// `material` is what the button is made of; without one the icon stands alone.
#[derive(Clone, Copy, Debug)]
pub struct PlayDisc {
    pub size: f32,
    pub glyph_size: f32,
    pub material: Option<Material>,
}

impl PlayDisc {
    pub fn of_size(size: f32) -> Self {
        Self {
            size,
            glyph_size: (size * GLYPH_RATIO).round(),
            material: Some(Material::Play),
        }
    }

    pub fn show(self, state: &State, look: Look<'_>) -> El {
        let theme = look.theme;
        let is_playing = state.playback.player().is_playing();
        let (glyph, label) = if is_playing {
            (Glyph::Pause, "Pause")
        } else {
            (Glyph::Play, "Play")
        };
        let ink = if self.material.is_some() {
            Ink::OnSun
        } else {
            Ink::Text
        };
        let icon = if state.now_playing.pulse.is_waiting_long() {
            theme.spinner(self.glyph_size, ink)
        } else {
            let swap = match theme.motion {
                Motion::Full => Transition::opacity()
                    .combined(Transition::scale(SWAP_SCALE).allow_small_scale()),
                Motion::Reduced => Transition::opacity(),
            };
            let motion = theme.motion.or_fade(arrive(SWAP));
            theme
                .glyph(glyph, self.glyph_size, ink)
                .key(label)
                .transition(swap)
                .transition_motion(motion, motion)
        };
        let inset = (self.size - self.glyph_size) / 2.0;
        let disc = self
            .material
            .map_or_else(el, |material| theme.disc(material, self.size))
            .size(self.size, self.size)
            .radius(self.size / 2.0)
            .child(icon.absolute(inset, inset));
        theme
            .pressable(disc, Availability::Ready, |state: &mut State, _| {
                state.play(Player::toggle);
            })
            .key("play or pause")
            .label(label)
            .help(label)
    }
}
