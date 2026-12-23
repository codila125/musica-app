//! The textures and icons of the current palette, decoded once each and shared by all who show them.

use std::cell::{Cell, RefCell};
use std::collections::HashMap;

use rune::Pixels;
use rune::image::{ImageError, ImageLimits, raster_rgba_contain};

use super::card_picture::{Raster, give};
use super::palette::PaletteName;
use super::picture_files::{Glyph, Material};

// Materials take four bytes a pixel, so none is kept larger than what still looks the same. They are
// soft and stretched over what they line, and only fine lines show the difference.
const LARGEST_SIDE: u32 = 1280;
const LARGEST_DISC_SIDE: u32 = 512;
const LARGEST_LINING_SIDE: u32 = 500;

type Decoded = HashMap<(PaletteName, Picture), Pixels>;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum Picture {
    Material(Material),
    Glyph(Glyph),
}

impl Picture {
    const fn largest_side(self) -> u32 {
        match self {
            Self::Material(Material::Disc | Material::Sun) => LARGEST_DISC_SIDE,
            Self::Material(
                Material::Surface
                | Material::Raised
                | Material::Outline
                | Material::Primary
                | Material::Danger
                | Material::Fleck,
            ) => LARGEST_LINING_SIDE,
            Self::Material(_) | Self::Glyph(_) => LARGEST_SIDE,
        }
    }

    const fn bytes(self, palette: PaletteName) -> &'static [u8] {
        match self {
            Self::Material(material) => material.bytes(palette),
            Self::Glyph(glyph) => glyph.bytes(palette),
        }
    }
}

/// Decodes a picture the first time it is asked for, on a worker: it fades in a moment later.
#[derive(Default)]
pub struct Pictures {
    decoded: RefCell<Decoded>,
    current: Cell<Option<PaletteName>>,
}

impl std::fmt::Debug for Pictures {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Pictures")
            .field("decoded", &self.decoded.borrow().len())
            .field("current", &self.current.get())
            .finish_non_exhaustive()
    }
}

impl Pictures {
    pub fn material(&self, palette: PaletteName, material: Material) -> Pixels {
        self.picture(palette, Picture::Material(material))
    }

    pub fn glyph(&self, palette: PaletteName, glyph: Glyph) -> Pixels {
        self.picture(palette, Picture::Glyph(glyph))
    }

    /// Lets go of every other palette's pictures when the look changes. Previews of other looks
    /// stay until then.
    pub fn change_to(&self, palette: PaletteName) {
        if self.current.replace(Some(palette)) == Some(palette) {
            return;
        }
        self.decoded
            .borrow_mut()
            .retain(|(owner, _), _| *owner == palette);
    }

    fn picture(&self, palette: PaletteName, picture: Picture) -> Pixels {
        let mut decoded = self.decoded.borrow_mut();
        if let Some(pixels) = decoded.get(&(palette, picture)) {
            return pixels.clone();
        }
        let pixels = Pixels::new();
        load(&pixels, picture, palette);
        decoded.insert((palette, picture), pixels.clone());
        pixels
    }
}

fn load(pixels: &Pixels, picture: Picture, palette: PaletteName) {
    // A picture of the app has no later frame for the texture to arrive in.
    if rune::is_headless() {
        fill(pixels, picture, palette);
        return;
    }
    let filled = pixels.clone();
    if let Err(error) = rune::task::spawn("musica texture", move || {
        fill(&filled, picture, palette);
    }) {
        log::error!("could not start decoding a texture: {error}");
    }
}

fn fill(pixels: &Pixels, picture: Picture, palette: PaletteName) {
    let make = move || {
        decode(picture, palette)
            .inspect_err(|error| log::error!("a texture could not be decoded: {error}"))
            .ok()
    };
    if let Some(raster) = make() {
        give(pixels, raster, make);
    }
}

fn decode(picture: Picture, palette: PaletteName) -> Result<Raster, ImageError> {
    let limits = ImageLimits::new();
    let side = picture.largest_side();
    let (width, height, rgba) = raster_rgba_contain(picture.bytes(palette), side, side, limits)?;
    let raster = Raster {
        width,
        height,
        rgba,
    };
    // The page's material was made for tall phones. On its side it fits a window, and its grain
    // stays fine.
    Ok(if picture == Picture::Material(Material::Cloth) {
        on_its_side(&raster)
    } else {
        raster
    })
}

/// Swaps the rows and columns of a picture.
fn on_its_side(raster: &Raster) -> Raster {
    const PIXEL: usize = 4;
    let row_length = usize::try_from(raster.width).unwrap_or(usize::MAX);
    let mut rgba = Vec::with_capacity(raster.rgba.len());
    for column in 0..row_length {
        let pixels = raster.rgba.as_chunks::<PIXEL>().0.iter();
        rgba.extend(pixels.skip(column).step_by(row_length).flatten());
    }
    Raster {
        width: raster.height,
        height: raster.width,
        rgba,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turns_a_picture_on_its_side() {
        // Given a picture two wide and three high, each pixel a number
        let picture = Raster {
            width: 2,
            height: 3,
            rgba: (1..=6).flat_map(|pixel| [pixel; 4]).collect(),
        };

        // When it is turned
        let turned = on_its_side(&picture);

        // Then its columns are its rows
        let pixels: Vec<u8> = turned.rgba.iter().copied().step_by(4).collect();
        assert_eq!((turned.width, turned.height), (3, 2));
        assert_eq!(pixels, [1, 3, 5, 2, 4, 6]);
    }

    #[test]
    fn shares_one_decoded_picture() {
        // Given no pictures yet
        let pictures = Pictures::default();

        // When the same icon is asked for twice
        let first = pictures.glyph(PaletteName::Night, Glyph::Play);
        let second = pictures.glyph(PaletteName::Night, Glyph::Play);
        first.set(1, 1, vec![0; 4]);

        // Then a change to one is a change to both
        assert_ne!(second.size(), (0, 0));
        assert_eq!(pictures.decoded.borrow().len(), 1);
    }

    #[test]
    fn lets_go_of_the_old_palette() {
        // Given pictures of two palettes
        let pictures = Pictures::default();
        pictures.glyph(PaletteName::Night, Glyph::Play);
        pictures.glyph(PaletteName::Dusk, Glyph::Play);

        // When the look changes to one of them
        pictures.change_to(PaletteName::Dusk);

        // Then the other's pictures are gone
        let owners: Vec<PaletteName> = pictures.decoded.borrow().keys().map(|k| k.0).collect();
        assert_eq!(owners, [PaletteName::Dusk]);
    }

    #[test]
    fn keeps_previews_of_other_palettes_while_the_look_stays() {
        // Given a look, and a preview of another one
        let pictures = Pictures::default();
        pictures.change_to(PaletteName::Dusk);
        pictures.glyph(PaletteName::Night, Glyph::Play);

        // When the next frame shows the same look
        pictures.change_to(PaletteName::Dusk);

        // Then the preview does not have to be decoded again
        assert_eq!(pictures.decoded.borrow().len(), 1);
    }

    #[test]
    fn keeps_all_materials_of_a_palette_in_little_memory() {
        // Given every texture of a palette
        let materials = Material::ALL.iter().map(|one| Picture::Material(*one));

        // When each is decoded
        let bytes: usize = materials
            .map(|material| decode(material, PaletteName::Dusk).unwrap().rgba.len())
            .sum();

        // Then together they stay small enough to keep
        assert!(bytes < 24_000_000, "{bytes} bytes");
    }

    #[test]
    fn decodes_every_picture_of_every_palette() {
        // Given every icon and texture in every palette
        let glyphs = Glyph::ALL.iter().map(|glyph| Picture::Glyph(*glyph));
        let materials = Material::ALL.iter().map(|one| Picture::Material(*one));
        let pictures: Vec<Picture> = glyphs.chain(materials).collect();

        // When each is decoded
        let broken: Vec<_> = PaletteName::ALL
            .into_iter()
            .flat_map(|palette| pictures.iter().map(move |picture| (*picture, palette)))
            .filter(|(picture, palette)| decode(*picture, *palette).is_err())
            .collect();

        // Then none is broken
        assert_eq!(broken, []);
    }
}
