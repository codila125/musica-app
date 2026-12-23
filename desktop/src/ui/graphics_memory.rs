//! Pictures that are kept on the graphics card only. The copy in the app's own memory goes as soon
//! as the card has it, which halves what pictures cost.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use rune::Pixels;

/// Decoded pixels, four bytes each.
#[derive(Debug, PartialEq, Eq)]
pub struct Raster {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// Remembers whether the card let go of a picture, as it does while the window is hidden.
#[derive(Clone, Debug, Default)]
pub struct GraphicsMemory {
    has_lost_some: Arc<AtomicBool>,
}

impl GraphicsMemory {
    /// Gives the card a picture. Once the card lets go of it, `take_reload_requested` of the
    /// picture says so, and it has to be given again.
    pub fn hold(&self, pixels: &Pixels, raster: Raster) {
        let has_lost_some = Arc::clone(&self.has_lost_some);
        pixels.on_reload(move |_| has_lost_some.store(true, Ordering::Release));
        pixels.set_gpu_only(raster.width, raster.height, raster.rgba);
    }

    /// Whether a picture was lost since the last time this was asked. Drawing the window again
    /// brings back those that are still shown.
    pub fn has_lost_some(&self) -> bool {
        self.has_lost_some.swap(false, Ordering::AcqRel)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn has_lost_nothing_that_was_just_given() {
        // Given a card that holds nothing
        let memory = GraphicsMemory::default();
        let pixels = Pixels::new();

        // When it is given a picture
        let raster = Raster {
            width: 2,
            height: 1,
            rgba: vec![9; 8],
        };
        memory.hold(&pixels, raster);

        // Then the picture is there, and nobody has to give it again
        assert_eq!(pixels.size(), (2, 1));
        assert!(!pixels.take_reload_requested());
        assert!(!memory.has_lost_some());
    }

    #[test]
    fn says_only_once_that_a_picture_was_lost() {
        // Given a card that let go of a picture
        let memory = GraphicsMemory::default();
        memory.has_lost_some.store(true, Ordering::Release);

        // When it is asked twice
        let answers = [memory.has_lost_some(), memory.has_lost_some()];

        // Then the window is drawn again once
        assert_eq!(answers, [true, false]);
    }
}
