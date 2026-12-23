//! Records and suns: the shapes everything in Musica is told with.

use std::time::Duration;

use rune::{El, Live, Pixels, Transition, el};

use super::horizon::rim_radius;
use super::motion::{Motion, Rise, arrive};
use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::covered_by;
use super::theme::Theme;

/// How much of a record its label covers.
pub const LABEL_RATIO: f32 = 0.36;
const HOLE_RATIO: f32 = 0.032;
const SMALLEST_HOLE: f32 = 2.0;
/// Corner radius of a cover, as a share of its size.
const COVER_CORNER_RATIO: f32 = 0.18;

const CROSSING: Duration = Duration::from_millis(1500);
const SUN_RISE: Duration = Duration::from_millis(1300);
const ECLIPSE_RECORD_RATIO: f32 = 0.98;
const ECLIPSE_LABEL_RATIO: f32 = 0.41;
const ECLIPSE_GLYPH_RATIO: f32 = 0.24;
/// Where the record stops, leaving a burning crescent at the upper right.
const ECLIPSE_REST: (f32, f32) = (-0.05, 0.06);
const ECLIPSE_APPROACH: (f32, f32) = (-0.9, 0.5);

/// The picture of the horizon: its size, and how far below its top the rim peaks.
const ARC_WIDTH: f32 = 1080.0;
const ARC_HEIGHT: f32 = 760.0;
const ARC_RIM: f32 = 26.0;
const ARC_FADE_START: f32 = 0.28;
const ARC_FADE_STRENGTH: f32 = 0.88;

/// Where the rim of a record too large to see whole runs through its parent.
#[derive(Clone, Copy, Debug)]
pub struct Horizon {
    /// Width the rim spans.
    pub width: f32,
    /// How far down the parent the rim peaks.
    pub top: f32,
    pub height: f32,
    pub depth: HorizonDepth,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HorizonDepth {
    Clear,
    /// Quietens the material lower down, under buttons.
    Faded,
}

impl Theme {
    /// A whole record with a picture as its label; the sun fills in when there is none.
    pub fn record_disc(&self, size: f32, label: Option<&Pixels>) -> El {
        self.record_with_label(size, size * LABEL_RATIO, label)
    }

    pub fn record_with_label(&self, size: f32, label_size: f32, label: Option<&Pixels>) -> El {
        self.record_around(size, self.record_label(label_size, label))
    }

    /// The round picture in the middle of a record.
    pub fn record_label(&self, size: f32, label: Option<&Pixels>) -> El {
        let sun = self.material(Material::SunSmall);
        covered_by(el(), label.unwrap_or(&sun))
            .size(size, size)
            .radius(size / 2.0)
    }

    /// A record with something of the caller's as its label.
    pub fn record_around(&self, size: f32, label: El) -> El {
        let hole = (size * HOLE_RATIO).max(SMALLEST_HOLE);
        self.disc(Material::Disc, size)
            .center()
            .child(label)
            .child(centred(self.disc(Material::Cloth, hole), hole, size))
    }

    /// A cover, or a small record while it is loading and when there is none.
    pub fn artwork(&self, cover: Option<&Pixels>, size: f32) -> El {
        self.rounded_artwork(cover, (size, (size * COVER_CORNER_RATIO).round()))
    }

    /// Artwork whose corners do not grow with it, for large covers.
    pub fn rounded_artwork(&self, cover: Option<&Pixels>, (size, radius): (f32, f32)) -> El {
        let shown = cover.filter(|cover| cover.size() != (0, 0));
        // A cover that is still loading draws itself the moment it arrives, over the record.
        let picture = cover.map(|cover| {
            covered_by(el(), cover)
                .absolute(0.0, 0.0)
                .size(size, size)
                .radius(radius)
        });
        el().size(size, size)
            .children(shown.is_none().then(|| self.record_disc(size, None)))
            .children(picture)
    }

    /// Something failed: a record crosses the sun until only a crescent burns.
    pub fn eclipse(&self, size: f32, reason: Option<Glyph>) -> El {
        let record_size = size * ECLIPSE_RECORD_RATIO;
        let label_size = size * ECLIPSE_LABEL_RATIO;
        let label = reason.map(|glyph| {
            self.disc(Material::Cloth, label_size)
                .center()
                .child(self.glyph(glyph, size * ECLIPSE_GLYPH_RATIO, Ink::Danger))
        });
        let approach = Transition::offset(ECLIPSE_APPROACH.0 * size, ECLIPSE_APPROACH.1 * size);
        let crossing = match self.motion {
            Motion::Full => Transition::opacity().combined(approach),
            Motion::Reduced => Transition::opacity(),
        };
        el().size(size, size)
            .child(self.disc(Material::Sun, size))
            .child(
                self.disc(Material::Disc, record_size)
                    .absolute(ECLIPSE_REST.0 * size, ECLIPSE_REST.1 * size)
                    .center()
                    .children(label)
                    .transition(crossing)
                    .transition_motion(
                        self.motion.or_fade(arrive(CROSSING)),
                        self.motion.or_fade(arrive(CROSSING)),
                    ),
            )
    }

    /// Something begins: a sun comes up.
    pub fn rising_sun(&self, size: f32) -> El {
        self.motion.rise(
            self.disc(Material::Sun, size),
            Rise {
                duration: SUN_RISE,
                distance: size / 2.0,
                ..Rise::default()
            },
        )
    }

    /// The edge of a record too large to see whole. A real circle cuts it, so its rim stays sharp.
    pub fn record_horizon(&self, horizon: Horizon) -> El {
        let radius = rim_radius(horizon.width);
        let scale = horizon.width / ARC_WIDTH;
        let picture = el()
            .absolute(radius - horizon.width / 2.0, -ARC_RIM * scale)
            .size(horizon.width, ARC_HEIGHT * scale)
            .pixels(&self.material(Material::Arc));
        self.horizon_showing(horizon, picture)
    }

    /// [`Self::record_horizon`] of a record that turns while music plays.
    pub fn turning_horizon(&self, horizon: Horizon, angle: &Live<f32>) -> El {
        let size = rim_radius(horizon.width) * 2.0;
        let record = covered_by(el(), &self.material(Material::Record))
            .absolute(0.0, 0.0)
            .size(size, size);
        self.horizon_showing(horizon, self.motion.turn(record, angle))
    }

    fn horizon_showing(&self, horizon: Horizon, picture: El) -> El {
        let radius = rim_radius(horizon.width);
        let record = el()
            .absolute(horizon.width / 2.0 - radius, 0.0)
            .size(radius * 2.0, radius * 2.0)
            .radius(radius)
            .clip_rounded(radius)
            .child(picture);
        let background = self.color(Ink::Background);
        let fade = (horizon.depth == HorizonDepth::Faded).then(|| {
            el().absolute(0.0, 0.0).w_full().h_full().linear_gradient(
                std::f32::consts::PI,
                [
                    (ARC_FADE_START, background.alpha(0.0)),
                    (1.0, background.alpha(ARC_FADE_STRENGTH)),
                ],
            )
        });
        el().absolute(0.0, horizon.top)
            .size(horizon.width, horizon.height)
            .clip_rounded(0.0)
            .inert()
            .child(record)
            .children(fade)
    }
}

/// Puts something in the middle of a square without moving what is already there.
fn centred(element: El, size: f32, around: f32) -> El {
    let inset = (around - size) / 2.0;
    element.absolute(inset, inset)
}
