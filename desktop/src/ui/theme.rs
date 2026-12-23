//! What every part of the app needs to draw itself: colours, materials, sizes and motion.

use std::cell::Cell;
use std::rc::Rc;

use rune::{Color, Cx, Pixels};

use super::motion::Motion;
use super::palette::{ColorScheme, Ink, Palette, PaletteName, ThemePreference};
use super::picture_files::{Glyph, Material};
use super::pictures::Pictures;

/// Every page starts and ends its content this far from the edges.
pub const PAGE_MARGIN: f32 = 20.0;
/// Space between a row's icon and its words.
pub const ROW_GAP: f32 = 14.0;
/// Space between things that belong together.
pub const TIGHT_GAP: f32 = 8.0;
/// The least room something to press takes up.
pub const PRESS_SIZE: f32 = 44.0;

pub const CARD_RADIUS: f32 = 20.0;
pub const NOTICE_RADIUS: f32 = 24.0;
pub const OVERLAY_RADIUS: f32 = 26.0;

/// The current look, handed to everything that draws. Cheap to clone.
#[derive(Clone, Debug)]
pub struct Theme {
    pub palette: &'static Palette,
    pub motion: Motion,
    pictures: Rc<Pictures>,
}

/// The listener's choice of look, and the pictures that go with it.
#[derive(Debug, Default)]
pub struct Appearance {
    pub preference: ThemePreference,
    pictures: Rc<Pictures>,
    motion: Cell<Motion>,
}

impl Appearance {
    pub fn new(preference: ThemePreference) -> Self {
        Self {
            preference,
            ..Self::default()
        }
    }

    /// The look for this frame. Pictures of the look before are let go of.
    pub fn theme<S>(&self, cx: &mut Cx<S>) -> Theme {
        let theme = Theme {
            motion: if cx.is_reduced_motion() {
                Motion::Reduced
            } else {
                Motion::Full
            },
            ..self.theme_for(if cx.system_dark() {
                ColorScheme::Dark
            } else {
                ColorScheme::Light
            })
        };
        self.pictures.change_to(theme.palette.name);
        self.motion.set(theme.motion);
        theme
    }

    /// Whether things may move, as the latest frame was told, for what runs between frames.
    pub const fn motion(&self) -> Motion {
        self.motion.get()
    }

    /// Whether pictures were lost while nobody looked, and drawing again would bring them back.
    pub fn has_lost_pictures(&self) -> bool {
        self.pictures.has_lost_some()
    }

    fn theme_for(&self, system: ColorScheme) -> Theme {
        Theme {
            palette: self.preference.resolve(system),
            motion: Motion::Full,
            pictures: Rc::clone(&self.pictures),
        }
    }
}

impl Theme {
    pub fn color(&self, ink: Ink) -> Color {
        self.palette.color(ink)
    }

    pub fn material(&self, material: Material) -> Pixels {
        self.pictures.material(self.palette.name, material)
    }

    pub fn glyph_picture(&self, glyph: Glyph) -> Pixels {
        self.pictures.glyph(self.palette.name, glyph)
    }

    /// The same page in another palette, for previews of it.
    pub fn in_palette(&self, name: PaletteName) -> Self {
        Self {
            palette: name.palette(),
            ..self.clone()
        }
    }

    /// How much brighter things get under the pointer: dark materials need more to be seen.
    pub const fn hover_lift(&self) -> f32 {
        match self.palette.scheme {
            ColorScheme::Light => 1.05,
            ColorScheme::Dark => 1.16,
        }
    }
}
