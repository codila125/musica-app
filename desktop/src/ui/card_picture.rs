//! Pictures that only the graphics card keeps. The copy in the app's own memory goes as soon as the
//! card has it, which halves what a picture costs.
//!
//! The card lets go of pictures while the window rests, and may do so without a word until a frame
//! needs one. Each is made again right there: made any later, it would be missing from a frame and
//! seem to blink.

use rune::Pixels;

/// Decoded pixels, four bytes each.
#[derive(Debug, PartialEq, Eq)]
pub struct Raster {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// Gives the card a picture. `make_again` may run while a frame is drawn, so it has to be quick.
pub fn give(
    pixels: &Pixels,
    raster: Raster,
    make_again: impl Fn() -> Option<Raster> + Send + Sync + 'static,
) {
    pixels.on_reload(move |pixels| {
        if let Some(raster) = make_again() {
            hand_over(pixels, raster);
        }
    });
    hand_over(pixels, raster);
}

#[expect(
    clippy::disallowed_methods,
    reason = "`give` makes a lost picture again before the frame that shows it"
)]
fn hand_over(pixels: &Pixels, raster: Raster) {
    pixels.set_gpu_only(raster.width, raster.height, raster.rgba);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_a_picture_of_the_right_size() {
        // Given a picture
        let raster = Raster {
            width: 2,
            height: 1,
            rgba: vec![9; 8],
        };

        // When the card is given it
        let pixels = Pixels::new();
        give(&pixels, raster, || None);

        // Then it is there and nobody has to make it again
        assert_eq!(pixels.size(), (2, 1));
        assert!(!pixels.needs_reload());
    }
}
