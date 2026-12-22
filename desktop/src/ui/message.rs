//! What the app says when there is nothing to list yet, or something failed.

use std::time::Duration;

use rune::{Align, El, col, row};

use super::motion::Rise;
use super::palette::Ink;
use super::picture_files::Material;
use super::theme::{PAGE_MARGIN, ROW_GAP, Theme};
use super::words::Lettering;

const LIST_MESSAGE_PADDING: (f32, f32) = (24.0, 48.0);
const LIST_MESSAGE_GAP: f32 = 12.0;
const LONGEST_LINE: f32 = 330.0;

const PAGE_GAP: f32 = 48.0;
const PAGE_PADDING: f32 = 32.0;
const PAGE_MESSAGE_GAP: f32 = 14.0;
const PAGE_ACTION_GAP: f32 = 24.0;
const WIDEST_WORDS: f32 = 380.0;
/// Pages narrower than this have a smaller headline and picture.
const ROOMY_PAGE: f32 = 760.0;

const LOADING_ROW_HEIGHT: f32 = 66.0;
const LOADING_COVER_SIZE: f32 = 48.0;
const LOADING_COVER_RADIUS: f32 = 9.0;
const LOADING_LINE_HEIGHTS: (f32, f32) = (13.0, 10.0);
const LOADING_LINE_GAP: f32 = 9.0;
const LOADING_FADE: f32 = 0.09;
/// Shares of the row, uneven on purpose, like the titles they stand in for.
const LOADING_WIDTHS: [(f32, f32); 9] = [
    (0.70, 0.34),
    (0.52, 0.28),
    (0.84, 0.40),
    (0.40, 0.30),
    (0.62, 0.24),
    (0.48, 0.38),
    (0.76, 0.30),
    (0.58, 0.26),
    (0.66, 0.34),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mood {
    /// Shows a rising sun.
    Beginning,
    /// Shows the sun eclipsed.
    Failure,
}

/// A whole page with one short message, such as nothing saved yet or a library that can't load.
#[derive(Clone, Copy, Debug)]
pub struct MessagePage<'a> {
    pub title: &'a str,
    pub message: &'a str,
    pub mood: Mood,
}

impl MessagePage<'_> {
    /// Fills its parent, which is `width` wide. `action` is the one thing to do about it.
    pub fn show(self, theme: &Theme, width: f32, action: Option<El>) -> El {
        let is_roomy = width >= ROOMY_PAGE;
        let headline = if is_roomy {
            Lettering::Headline
        } else {
            Lettering::Message
        };
        let picture = match (self.mood, is_roomy) {
            (Mood::Failure, true) => theme.eclipse(260.0, None),
            (Mood::Failure, false) => theme.eclipse(200.0, None),
            (Mood::Beginning, true) => theme.rising_sun(320.0),
            (Mood::Beginning, false) => theme.rising_sun(220.0),
        };
        let title = theme.grained(theme.paragraph(self.title, headline, Ink::Text));
        let words = col()
            .shrink()
            .max_w(WIDEST_WORDS)
            .items_start()
            .child(title.role("heading").label(self.title))
            .child(
                theme
                    .paragraph(self.message, Lettering::Lead, Ink::TextSecondary)
                    .mt(PAGE_MESSAGE_GAP)
                    .max_w(LONGEST_LINE),
            )
            .children(action.map(|action| action.mt(PAGE_ACTION_GAP)));
        row()
            .w_full()
            .h_full()
            .center()
            .gap(if is_roomy { PAGE_GAP } else { PAGE_PADDING })
            .px(PAGE_PADDING)
            .child(words)
            .child(picture)
    }
}

impl Theme {
    /// Said in place of a list's rows when there are none, such as no search results.
    pub fn list_message(&self, title: &str, message: &str) -> El {
        let title_words = self
            .paragraph(title, Lettering::Message, Ink::Text)
            .align(Align::Center);
        col()
            .w_full()
            .items_center()
            .px(LIST_MESSAGE_PADDING.0)
            .py(LIST_MESSAGE_PADDING.1)
            .gap(LIST_MESSAGE_GAP)
            .child(self.grained(title_words).role("heading").label(title))
            .child(
                self.paragraph(message, Lettering::Lead, Ink::TextSecondary)
                    .align(Align::Center)
                    .max_w(LONGEST_LINE),
            )
    }

    /// Rows of a list that is still loading.
    pub fn loading_rows(&self) -> El {
        let rows = LOADING_WIDTHS
            .iter()
            .zip(0_u8..)
            .map(|(&(title, detail), place)| {
                let line = |material, share, height: f32| {
                    self.surface(material, height / 2.0).w_frac(share).h(height)
                };
                row()
                    .w_full()
                    .h(LOADING_ROW_HEIGHT)
                    .items_center()
                    .gap(ROW_GAP)
                    .px(PAGE_MARGIN)
                    .layer_opacity(f32::from(place).mul_add(-LOADING_FADE, 1.0))
                    .child(
                        self.surface(Material::Raised, LOADING_COVER_RADIUS)
                            .size(LOADING_COVER_SIZE, LOADING_COVER_SIZE),
                    )
                    .child(
                        col()
                            .grow(1.0)
                            .gap(LOADING_LINE_GAP)
                            .child(line(Material::Raised, title, LOADING_LINE_HEIGHTS.0))
                            .child(line(Material::Surface, detail, LOADING_LINE_HEIGHTS.1)),
                    )
            });
        // Lists that load at once should not flash these rows first.
        let waiting = Rise {
            distance: 0.0,
            ..Rise::after(Duration::from_millis(150))
        };
        self.motion
            .rise(col().w_full().children(rows), waiting)
            .key("loading rows")
            .role("progressbar")
            .label("Loading")
            .busy(true)
    }
}
