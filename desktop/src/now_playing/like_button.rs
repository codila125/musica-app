//! The heart: it leaps when a song is liked, and light bursts from it.

use std::f32::consts::TAU;
use std::fmt;
use std::sync::Arc;
use std::time::Duration;

use rune::{El, Transition, Tween, el};

use super::Look;
use crate::music::Track;
use crate::state::State;
use crate::ui::motion::{Motion, overshoot};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;
use crate::ui::theme::PRESS_SIZE;

const RAYS: u8 = 10;
const BURST: Duration = Duration::from_millis(520);
const RAY_SIZE: (f32, f32) = (2.5, 7.0);
/// How far the rays are from the middle, in sizes of the heart.
const RAY_DISTANCE: f32 = 0.66;
const BURST_GROWTH: (f32, f32) = (0.7, 1.2);
const LEAP_SCALE: f32 = 0.6;

/// The light around a heart that was just pressed. It fades by itself.
pub struct Burst {
    track_id: String,
    light: Tween<f32>,
    growth: Tween<f32>,
}

impl fmt::Debug for Burst {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Burst")
            .field("track_id", &self.track_id)
            .finish_non_exhaustive()
    }
}

impl State {
    fn press_heart(&mut self, track: &Track) {
        self.toggle_favorite(track);
        let is_liked = self.collections.is_favorite(track);
        self.now_playing.burst = is_liked.then(|| Burst {
            track_id: track.id.clone(),
            light: Tween::linear(1.0, 0.0, BURST),
            growth: Tween::linear(BURST_GROWTH.0, BURST_GROWTH.1, BURST),
        });
    }
}

pub fn show(state: &State, look: Look<'_>, (track, size): (&Arc<Track>, f32)) -> El {
    let theme = look.theme;
    let is_liked = state.collections.is_favorite(track);
    let (glyph, label) = if is_liked {
        (Glyph::FavoriteFilled, "Unlike track")
    } else {
        (Glyph::Favorite, "Like track")
    };
    let leap = match theme.motion {
        Motion::Full if is_liked => Transition::scale(LEAP_SCALE).allow_small_scale(),
        Motion::Full | Motion::Reduced => Transition::opacity(),
    };
    let inset = (PRESS_SIZE - size) / 2.0;
    let heart = theme
        .glyph(glyph, size, Ink::TextSecondary)
        .key(format!("{label} {}", track.id))
        .absolute(inset, inset)
        .transition(leap)
        .transition_motion(theme.motion.or_fade(overshoot()), rune::Anim::INSTANT);
    let burst = (state.now_playing.burst.as_ref())
        .filter(|burst| burst.track_id == track.id && theme.motion == Motion::Full)
        .map(|burst| rays(look, burst, size));
    let circle = el()
        .size(PRESS_SIZE, PRESS_SIZE)
        .radius(PRESS_SIZE / 2.0)
        .children(burst)
        .child(heart);
    let track = Arc::clone(track);
    theme
        .pressable(circle, Availability::Ready, move |state: &mut State, _| {
            state.press_heart(&track);
        })
        .key("like")
        .label(label)
        .help(label)
}

fn rays(look: Look<'_>, burst: &Burst, size: f32) -> El {
    let distance = size * RAY_DISTANCE;
    let middle = PRESS_SIZE / 2.0;
    let rays = (0..RAYS).map(|ray| {
        let angle = TAU * f32::from(ray) / f32::from(RAYS);
        let (width, height) = RAY_SIZE;
        el().absolute(
            angle.sin().mul_add(distance, middle) - width / 2.0,
            angle.cos().mul_add(-distance, middle) - height / 2.0,
        )
        .size(width, height)
        .radius(width / 2.0)
        .fill(look.theme.color(Ink::Liked))
        .rotate(angle)
    });
    el().absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .inert()
        .live_opacity(&burst.light)
        .live_scale(&burst.growth)
        .children(rays)
}
