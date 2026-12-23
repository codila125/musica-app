//! An artist, or an album on an artist's page: a picture, words and the way in.

use rune::{El, col, el, row};

use super::look::Look;
use crate::shell::route::Route;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::{Availability, covered_by};
use crate::ui::theme::{PAGE_MARGIN, ROW_GAP};
use crate::ui::words::Lettering;

pub const ARTIST_ROW_HEIGHT: f32 = 70.0;
const PORTRAIT_SIZE: f32 = 52.0;
const COVER_SIZE: f32 = 48.0;
const CHEVRON_SIZE: f32 = 22.0;
const END_PADDING: f32 = 14.0;

#[derive(Debug)]
pub struct BrowseRow<'a> {
    pub title: &'a str,
    pub details: &'a str,
    pub picture: Option<&'a str>,
    /// Where it leads, which also decides the shape of its picture.
    pub route: Route,
    pub height: f32,
}

impl BrowseRow<'_> {
    pub fn show(self, state: &State, look: &Look) -> El {
        let theme = &look.theme;
        let picture = if matches!(self.route, Route::Artist(_)) {
            portrait(state, look, (self.title, self.picture))
        } else {
            let cover = look.cover(state, self.picture, COVER_SIZE);
            theme.artwork(cover.as_ref(), COVER_SIZE)
        };
        let details = (!self.details.is_empty())
            .then(|| theme.words(self.details, Lettering::Small, Ink::TextSecondary));
        let query = state.library.search.query();
        let line = row()
            .w_full()
            .h(self.height)
            .items_center()
            .gap(ROW_GAP)
            .pl(PAGE_MARGIN)
            .pr(END_PADDING)
            .child(picture)
            .child(
                col()
                    .grow(1.0)
                    .shrink()
                    .min_w(0.0)
                    .child(theme.highlighted(self.title, query, (Lettering::Name, Ink::Text)))
                    .children(details),
            )
            .child(theme.glyph(Glyph::ChevronRight, CHEVRON_SIZE, Ink::TextSecondary));
        let route = self.route;
        theme
            .pressable(line, Availability::Ready, move |state: &mut State, _| {
                state.open_page(route.clone());
            })
            .label(self.title)
    }
}

/// An artist's round picture over their initials, which show until it arrives.
fn portrait(state: &State, look: &Look, (name, address): (&str, Option<&str>)) -> El {
    let theme = &look.theme;
    let initials = artist_initials(name);
    let mark = if initials.is_empty() {
        theme.glyph(Glyph::Artist, CHEVRON_SIZE, Ink::TextSecondary)
    } else {
        theme.whole_words(initials, Lettering::Name, Ink::TextSecondary)
    };
    let picture = look.cover(state, address, PORTRAIT_SIZE).map(|picture| {
        covered_by(el(), &picture)
            .absolute(0.0, 0.0)
            .size(PORTRAIT_SIZE, PORTRAIT_SIZE)
            .radius(PORTRAIT_SIZE / 2.0)
    });
    theme
        .surface(Material::Raised, PORTRAIT_SIZE / 2.0)
        .size(PORTRAIT_SIZE, PORTRAIT_SIZE)
        .center()
        .child(mark)
        .children(picture)
}

/// The first letter of an artist's first two words. Empty when the name has no letters.
fn artist_initials(name: &str) -> String {
    name.split_whitespace()
        .filter_map(|word| word.chars().find(|letter| letter.is_alphanumeric()))
        .take(2)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::artist_initials;

    #[test]
    fn takes_the_first_letters_of_two_words() {
        // Given names with two words, one word, symbols and nothing but symbols
        let names = [
            "Nina Simone",
            "Low",
            "(The) !Band! Plays",
            "!!!",
            "安室 奈美恵",
        ];

        // When their initials are taken
        let initials = names.map(artist_initials);

        // Then symbols do not count
        assert_eq!(initials, ["NS", "L", "TB", "", "安奈"]);
    }
}
