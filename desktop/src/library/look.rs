//! What pages are drawn with.

use rune::Pixels;

use crate::shell::layout::WindowClass;
use crate::state::State;
use crate::ui::covers::Covers;

use crate::ui::theme::Theme;

/// The theme and the space a page has. Cheap to clone, so rows can keep one.
#[derive(Clone, Debug)]
pub struct Look {
    pub theme: Theme,
    pub class: WindowClass,
    /// Between the record at the left and an open player.
    pub width: f32,
    /// What the player covers at the bottom.
    pub bottom: f32,
    /// Pixels for every point of the screen.
    pub scale: f32,
}

impl Look {
    /// The picture at `address`, `size` wide. `None` when there is no address.
    pub fn cover(&self, state: &State, address: Option<&str>, size: f32) -> Option<Pixels> {
        let covers: &Covers = &state.covers;
        address.map(|address| covers.cover(address, size, self.scale))
    }
}
