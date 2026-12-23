//! The top of a page.

use rune::{El, Tx, row};

use super::button::IconButton;
use super::palette::Ink;
use super::picture_files::Glyph;
use super::theme::{PAGE_MARGIN, Theme};
use super::words::Lettering;

pub const TITLE_HEADER_HEIGHT: f32 = 66.0;
pub const BACK_HEADER_HEIGHT: f32 = 52.0;
/// Shifts the round button so the drawn arrow, not the circle around it, meets the margin.
const ARROW_INSET: f32 = 6.0;

impl Theme {
    /// The large title of a tab's first page, and its buttons at the end.
    pub fn title_header(&self, title: &str, end: impl IntoIterator<Item = El>) -> El {
        let words = self.grained(self.words(title, Lettering::Title, Ink::Text));
        row()
            .w_full()
            .h(TITLE_HEADER_HEIGHT)
            .items_center()
            .justify_between()
            .px(PAGE_MARGIN)
            .child(words.role("heading").label(title))
            .child(row().items_center().children(end))
    }

    /// The back arrow of a page opened from another one, and its buttons at the end.
    pub fn back_header<S: 'static>(
        &self,
        end: impl IntoIterator<Item = El>,
        on_back: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        row()
            .w_full()
            .h(BACK_HEADER_HEIGHT)
            .items_center()
            .justify_between()
            .px(ARROW_INSET)
            .child(
                IconButton::new(Glyph::ArrowBack, "Back")
                    .glyph_size(25.0)
                    .show(self, on_back),
            )
            .child(row().items_center().children(end))
    }
}
