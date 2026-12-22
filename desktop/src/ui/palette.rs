//! Every colour in Musica. Each palette grows out of one Horizon logo variant.

use rune::Color;
use serde::{Deserialize, Serialize};

/// One of the three looks of the app.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PaletteName {
    Sunset,
    Dusk,
    Night,
}

/// What the listener chose: one look, or whichever fits the computer's own appearance.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThemePreference {
    #[default]
    System,
    #[serde(untagged)]
    Named(PaletteName),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ColorScheme {
    Light,
    Dark,
}

/// What a colour is for. The palette turns it into the colour itself.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Ink {
    Text,
    TextSecondary,
    Background,
    BackgroundSelected,
    Accent,
    OnAccent,
    Danger,
    Liked,
    /// Selected words and icons on the page; the accent itself is too light or dark to read.
    Selected,
    /// The part of a progress line that is still to come.
    Track,
    OnRecord,
    OnRecordSelected,
    /// Glow behind words that sit straight on the record.
    Halo,
    OnSun,
    Shadow,
    Backdrop,
}

#[derive(Debug)]
pub struct Palette {
    pub name: PaletteName,
    pub scheme: ColorScheme,
    text: u32,
    text_secondary: u32,
    background: u32,
    background_selected: u32,
    accent: u32,
    on_accent: u32,
    danger: u32,
    liked: u32,
    selected: u32,
    track: u32,
    on_record: u32,
    on_record_selected: u32,
    halo: u32,
    on_sun: u32,
}

const SHADOW_STRENGTH: f32 = 0.35;
const BACKDROP_STRENGTH: f32 = 0.55;

static SUNSET: Palette = Palette {
    name: PaletteName::Sunset,
    scheme: ColorScheme::Light,
    text: 0x004A_1B0C,
    text_secondary: 0x007C_4635,
    background: 0x00F5_EEE3,
    background_selected: 0x00DE_CBB4,
    accent: 0x00BD_4720,
    on_accent: 0x00FF_F6E8,
    danger: 0x00A3_2D2D,
    liked: 0x00D8_5A30,
    selected: 0x00A8_401D,
    track: 0x00DB_C6AD,
    on_record: 0x002E_0F05,
    on_record_selected: 0x002E_0F05,
    halo: 0x00F0_BE82,
    on_sun: 0x002E_0F05,
};

static DUSK: Palette = Palette {
    name: PaletteName::Dusk,
    scheme: ColorScheme::Dark,
    text: 0x00EE_EDFE,
    text_secondary: 0x00B9_B4F0,
    background: 0x001B_1745,
    background_selected: 0x003C_3489,
    accent: 0x00F0_997B,
    on_accent: 0x002A_0F0A,
    danger: 0x00F6_A3A3,
    liked: 0x00F0_997B,
    selected: 0x00F7_B49C,
    track: 0x004B_429B,
    on_record: 0x00EE_EDFE,
    on_record_selected: 0x00FF_D2C0,
    halo: 0x0025_1D66,
    on_sun: 0x002A_0F0A,
};

static NIGHT: Palette = Palette {
    name: PaletteName::Night,
    scheme: ColorScheme::Dark,
    text: 0x00F1_EFE8,
    text_secondary: 0x00B4_B2A9,
    background: 0x0017_1716,
    background_selected: 0x003A_3A37,
    accent: 0x00FA_C775,
    on_accent: 0x002B_1D05,
    danger: 0x00F0_9595,
    liked: 0x00FA_C775,
    selected: 0x00FA_C775,
    track: 0x004A_4A45,
    on_record: 0x00F1_EFE8,
    on_record_selected: 0x00FA_C775,
    halo: 0x0006_231A,
    on_sun: 0x002B_1D05,
};

impl PaletteName {
    pub const ALL: [Self; 3] = [Self::Sunset, Self::Dusk, Self::Night];

    pub fn palette(self) -> &'static Palette {
        match self {
            Self::Sunset => &SUNSET,
            Self::Dusk => &DUSK,
            Self::Night => &NIGHT,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::Sunset => "Sunset",
            Self::Dusk => "Dusk",
            Self::Night => "Night",
        }
    }
}

impl ThemePreference {
    /// The palette to show now, given the computer's own appearance.
    pub fn resolve(self, system: ColorScheme) -> &'static Palette {
        match (self, system) {
            (Self::Named(name), _) => name.palette(),
            (Self::System, ColorScheme::Light) => &SUNSET,
            (Self::System, ColorScheme::Dark) => &NIGHT,
        }
    }
}

impl Palette {
    pub fn color(&self, ink: Ink) -> Color {
        let value = match ink {
            Ink::Text => self.text,
            Ink::TextSecondary => self.text_secondary,
            Ink::Background => self.background,
            Ink::BackgroundSelected => self.background_selected,
            Ink::Accent => self.accent,
            Ink::OnAccent => self.on_accent,
            Ink::Danger => self.danger,
            Ink::Liked => self.liked,
            Ink::Selected => self.selected,
            Ink::Track => self.track,
            Ink::OnRecord => self.on_record,
            Ink::OnRecordSelected => self.on_record_selected,
            Ink::Halo => self.halo,
            Ink::OnSun => self.on_sun,
            Ink::Shadow => return Color::BLACK.alpha(SHADOW_STRENGTH),
            Ink::Backdrop => return Color::BLACK.alpha(BACKDROP_STRENGTH),
        };
        Color::srgb(value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_system_when_nothing_is_chosen() {
        // Given no choice of theme
        let preference = ThemePreference::System;

        // When the palette is worked out for a light and a dark system
        let names = [ColorScheme::Light, ColorScheme::Dark].map(|s| preference.resolve(s).name);

        // Then the light one is Sunset and the dark one Night
        assert_eq!(names, [PaletteName::Sunset, PaletteName::Night]);
    }

    #[test]
    fn keeps_the_chosen_palette_whatever_the_system_shows() {
        // Given a chosen palette
        let preference = ThemePreference::Named(PaletteName::Dusk);

        // When the palette is worked out for a light system
        let palette = preference.resolve(ColorScheme::Light);

        // Then it is the chosen one
        assert_eq!(palette.name, PaletteName::Dusk);
    }

    #[test]
    fn reads_back_every_choice_it_saves() {
        // Given every choice there is, as saved
        let saved = [
            (ThemePreference::System, r#""system""#),
            (ThemePreference::Named(PaletteName::Sunset), r#""sunset""#),
            (ThemePreference::Named(PaletteName::Dusk), r#""dusk""#),
            (ThemePreference::Named(PaletteName::Night), r#""night""#),
        ];

        // When each is written and read again
        let written = saved.map(|(choice, _)| serde_json::to_string(&choice).unwrap());
        let read = saved.map(|(_, text)| serde_json::from_str::<ThemePreference>(text).unwrap());

        // Then the words and the choices stay the same
        assert_eq!(written, saved.map(|(_, text)| text.to_owned()));
        assert_eq!(read, saved.map(|(choice, _)| choice));
    }
}
