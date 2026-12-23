//! Things made of the palette's materials, and what they do under the pointer.

use rune::{Cursor, El, Pixels, SurfaceFit, Tx, el};

use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::theme::Theme;

const DIVIDER_HEIGHT: f32 = 2.0;
const DISABLED_OPACITY: f32 = 0.5;
const FOCUS_RING_WIDTH: f32 = 2.0;
const FOCUS_RING_GAP: f32 = 2.0;

/// Whether something can be pressed now.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Availability {
    #[default]
    Ready,
    /// Working on what was asked: shows a spinner and takes no more presses.
    Busy,
    Disabled,
}

/// Lays a picture over the whole element, cut to fit and rounded with its corners.
pub fn covered_by(element: El, picture: &Pixels) -> El {
    element.pixels_fit(picture, SurfaceFit::Fill)
}

impl Theme {
    /// An element made of a material, as large as what is put in it.
    pub fn surface(&self, material: Material, radius: f32) -> El {
        self.lined(el(), material, radius)
    }

    /// Lines an element with a material, under everything put in it.
    pub fn lined(&self, element: El, material: Material, radius: f32) -> El {
        // A layer of its own: a picture on the element itself would give it the picture's shape.
        let lining = covered_by(el(), &self.material(material))
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .radius(radius);
        element.radius(radius).child(lining)
    }

    /// The paper or slate that pages lie on.
    pub fn page_cloth(&self) -> El {
        covered_by(el(), &self.material(Material::Cloth)).fill(self.color(Ink::Background))
    }

    /// A circle made of a material.
    pub fn disc(&self, material: Material, size: f32) -> El {
        covered_by(el(), &self.material(material))
            .size(size, size)
            .radius(size / 2.0)
    }

    /// An icon with the palette's grain in it. The filled heart keeps the sun's own colours.
    pub fn glyph(&self, glyph: Glyph, size: f32, ink: Ink) -> El {
        let icon = el()
            .size(size, size)
            .pixels_fit(&self.glyph_picture(glyph), SurfaceFit::Fit);
        if glyph == Glyph::FavoriteFilled {
            return icon;
        }
        icon.pixels_tint(self.color(ink))
    }

    /// A thin strip of material between rows of one card.
    pub fn divider(&self) -> El {
        el().w_full()
            .h(DIVIDER_HEIGHT)
            .pixels(&self.material(Material::Line))
    }

    /// Gives an element everything that can be pressed has: it lifts under the pointer, gives a
    /// little when pressed, and shows a ring when the keyboard reaches it.
    pub fn pressable<S: 'static>(
        &self,
        element: El,
        availability: Availability,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let element = element.role("button");
        match availability {
            Availability::Ready => self
                .motion
                .press(self.focusable(element))
                .hover_brightness(self.hover_lift())
                .cursor(Cursor::Pointer)
                .press_on_return()
                .on_press(handler),
            Availability::Busy => element.disabled(true).busy(true).opacity(DISABLED_OPACITY),
            Availability::Disabled => element.disabled(true).opacity(DISABLED_OPACITY),
        }
    }

    /// Lets the keyboard reach an element, and shows where it is.
    pub fn focusable(&self, element: El) -> El {
        element.focusable(true).focus_ring(
            FOCUS_RING_WIDTH,
            FOCUS_RING_GAP,
            self.color(Ink::Accent),
        )
    }
}
