//! Lettering: the bundled font and the styles words come in.

use rune::text as rune_text;
use rune::{El, TextStyle, col, el};

use super::palette::Ink;
use super::picture_files::Material;
use super::surface::covered_by;
use super::theme::Theme;

pub const FONT_FAMILY: &str = "Instrument Sans";

pub static FONTS: &[&[u8]] = &[
    include_bytes!("../../assets/fonts/InstrumentSans_400Regular.ttf"),
    include_bytes!("../../assets/fonts/InstrumentSans_500Medium.ttf"),
    include_bytes!("../../assets/fonts/InstrumentSans_600SemiBold.ttf"),
    include_bytes!("../../assets/fonts/InstrumentSans_700Bold.ttf"),
];

const MEDIUM: f32 = 500.0;
const SEMI_BOLD: f32 = 600.0;
const BOLD: f32 = 700.0;

/// What words are used for, which decides their size, weight and spacing.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Lettering {
    /// The one message of a full page.
    Headline,
    /// A message under a header, such as no results.
    Message,
    Title,
    SongTitle,
    SheetTitle,
    Section,
    Lead,
    #[default]
    Default,
    /// Song names, row titles and button labels.
    Name,
    Small,
    SmallBold,
    Caption,
    /// The caption of the tab that is open.
    CaptionCurrent,
    /// Words being typed.
    Input,
    /// Times, whose digits keep their place while they count.
    Time,
}

impl Lettering {
    pub const fn style(self) -> TextStyle {
        match self {
            Self::Headline => TextStyle::new(44.0, SEMI_BOLD).lh(47.0).tracking(-1.76),
            Self::Message => TextStyle::new(35.0, SEMI_BOLD).lh(40.0).tracking(-1.2),
            Self::Title => TextStyle::new(32.0, SEMI_BOLD).lh(37.0).tracking(-0.96),
            Self::SongTitle => TextStyle::new(27.0, SEMI_BOLD).lh(33.0).tracking(-0.7),
            Self::SheetTitle => TextStyle::new(22.0, SEMI_BOLD).lh(28.0).tracking(-0.3),
            Self::Section => TextStyle::new(19.0, SEMI_BOLD).lh(26.0).tracking(-0.2),
            Self::Lead => TextStyle::new(17.0, MEDIUM).lh(25.0),
            Self::Default => TextStyle::new(15.0, MEDIUM).lh(21.0),
            Self::Name => TextStyle::new(15.0, SEMI_BOLD).lh(20.0),
            Self::Small => TextStyle::new(13.0, MEDIUM).lh(18.0),
            Self::SmallBold => TextStyle::new(14.0, SEMI_BOLD).lh(19.0),
            Self::Caption => TextStyle::new(12.0, SEMI_BOLD).lh(16.0),
            Self::CaptionCurrent => TextStyle::new(12.0, BOLD).lh(16.0),
            Self::Input => TextStyle::new(16.0, MEDIUM).lh(24.0),
            Self::Time => TextStyle::new(13.0, MEDIUM).lh(18.0).features("'tnum' 1"),
        }
    }
}

impl Theme {
    /// Words on one line, cut short with "…" where there is no more room.
    pub fn words(&self, words: impl Into<String>, lettering: Lettering, ink: Ink) -> El {
        self.whole_words(words, lettering, ink).truncate()
    }

    /// Words that continue on the next line where there is no more room.
    pub fn paragraph(&self, words: impl Into<String>, lettering: Lettering, ink: Ink) -> El {
        self.whole_words(words, lettering, ink).wrap()
    }

    /// Words on one line that is never cut short: the room must be there.
    pub fn whole_words(&self, words: impl Into<String>, lettering: Lettering, ink: Ink) -> El {
        rune_text(words.into())
            .font(lettering.style())
            .color(self.color(ink))
    }

    /// Large lettering with the palette's grain in it. The grain is flecks in the page's own
    /// colour, so it shows on the letters and vanishes beside them: use it straight on a page,
    /// not on a card.
    pub fn grained(&self, words: El) -> El {
        let fleck = covered_by(el(), &self.material(Material::Fleck));
        // A column gives the words its own width, so long ones wrap inside it.
        col()
            .shrink()
            .child(words)
            .child(fleck.absolute(0.0, 0.0).w_full().h_full().inert())
    }
}
