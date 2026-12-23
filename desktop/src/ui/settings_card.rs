//! Cards of settings, one row each with thin strips of material between them.

use rune::{El, Tx, col, el, row};

use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::Availability;
use super::theme::{CARD_RADIUS, PRESS_SIZE, ROW_GAP, Theme};
use super::words::Lettering;

const LABEL_GAP: f32 = 10.0;
const CARD_PADDING: (f32, f32) = (16.0, 4.0);
const ROW_HEIGHT: f32 = 66.0;
const ROW_PADDING: f32 = 11.0;
const USE_HEIGHT: f32 = 36.0;

/// What one row of settings says about itself.
#[derive(Clone, Copy, Debug)]
pub struct SettingsRow<'a> {
    pub title: &'a str,
    pub detail: Option<&'a str>,
    pub glyph: Option<Glyph>,
    /// The chosen one of several rows has its icon in the selected colour.
    pub is_selected: bool,
}

impl<'a> SettingsRow<'a> {
    pub const fn new(title: &'a str) -> Self {
        Self {
            title,
            detail: None,
            glyph: None,
            is_selected: false,
        }
    }

    /// The row with a switch, button or mark at its end.
    pub fn show(self, theme: &Theme, end: Option<El>) -> El {
        line(self.about(theme), end)
    }

    /// A row that opens more about itself; the control at its end keeps its own press.
    pub fn show_pressable<S: 'static>(
        self,
        theme: &Theme,
        end: Option<El>,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let about = theme
            .pressable(self.about(theme), Availability::Ready, handler)
            .key(self.title.to_owned())
            .label(self.title);
        line(about, end)
    }

    fn about(&self, theme: &Theme) -> El {
        let ink = if self.is_selected {
            Ink::Selected
        } else {
            Ink::TextSecondary
        };
        let detail = self
            .detail
            .map(|detail| theme.paragraph(detail, Lettering::Small, Ink::TextSecondary));
        row()
            .grow(1.0)
            .shrink()
            .min_h(PRESS_SIZE)
            .items_center()
            .gap(ROW_GAP)
            .children(self.glyph.map(|glyph| theme.glyph(glyph, 24.0, ink)))
            .child(
                col()
                    .grow(1.0)
                    .shrink()
                    .gap(1.0)
                    .child(
                        // A folder's path may have no space to break at.
                        theme
                            .paragraph(self.title, Lettering::Name, Ink::Text)
                            .wrap_anywhere(),
                    )
                    .children(detail),
            )
    }
}

fn line(about: El, end: Option<El>) -> El {
    row()
        .w_full()
        .min_h(ROW_HEIGHT)
        .items_center()
        .gap(ROW_GAP)
        .py(ROW_PADDING)
        .child(about)
        .children(end)
}

impl Theme {
    /// A small heading above a card with one row for each setting.
    pub fn settings_card(&self, label: &str, rows: impl IntoIterator<Item = El>) -> El {
        let lines = rows.into_iter().enumerate().flat_map(|(place, row)| {
            let divider = (place > 0).then(|| self.divider());
            divider.into_iter().chain([row])
        });
        let card = self
            .surface(Material::Surface, CARD_RADIUS)
            .w_full()
            .px(CARD_PADDING.0)
            .py(CARD_PADDING.1)
            .child(col().w_full().children(lines));
        col()
            .w_full()
            .gap(LABEL_GAP)
            .child(
                self.words(label, Lettering::SmallBold, Ink::TextSecondary)
                    .role("heading"),
            )
            .child(card)
    }

    /// The end of a music source's row: a check mark on the one in use, a way to use the others.
    pub fn source_radio<S: 'static>(
        &self,
        radio: SourceRadio<'_>,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let mark = if radio.is_selected {
            self.glyph(Glyph::Check, 24.0, Ink::Selected)
        } else {
            self.surface(Material::Raised, USE_HEIGHT / 2.0)
                .h(USE_HEIGHT)
                .items_center()
                .px(ROW_GAP)
                .child(self.whole_words("Use", Lettering::SmallBold, Ink::Text))
        };
        let area = el()
            .min_w(PRESS_SIZE)
            .h(PRESS_SIZE)
            .items_center()
            .justify_end()
            .child(mark);
        self.pressable(area, radio.availability, handler)
            .key(format!("use {}", radio.label))
            .role("radio")
            .label(radio.label)
            .checked(radio.is_selected)
    }
}

/// Whether a music source is the one in use. `label` is for screen readers.
#[derive(Clone, Copy, Debug)]
pub struct SourceRadio<'a> {
    pub label: &'a str,
    pub is_selected: bool,
    pub availability: Availability,
}
