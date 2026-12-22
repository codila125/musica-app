//! Picks the searched words out of a title.

use std::ops::Range;

use rune::{El, Span, rich};

use super::palette::Ink;
use super::theme::Theme;
use super::words::Lettering;

/// Where any word of a search appears in a text, in any case.
pub fn matches_of(text: &str, query: &str) -> Vec<Range<usize>> {
    let mut words: Vec<&str> = query.split_whitespace().collect();
    // Longest first, so "love" wins over "lo" when both are searched for.
    words.sort_by_key(|word| std::cmp::Reverse(word.len()));

    let mut found: Vec<Range<usize>> = Vec::new();
    for (start, _) in text.char_indices() {
        if found.last().is_some_and(|last| start < last.end) {
            continue;
        }
        let rest = text.get(start..).unwrap_or_default();
        if let Some(length) = words.iter().find_map(|word| length_matching(rest, word)) {
            found.push(start..start + length);
        }
    }
    found
}

/// How much of the beginning of `text` is `word`, whatever the case of either.
fn length_matching(text: &str, word: &str) -> Option<usize> {
    let mut letters = text.char_indices();
    for wanted in word.chars() {
        let (_, letter) = letters.next()?;
        if !letter.to_lowercase().eq(wanted.to_lowercase()) {
            return None;
        }
    }
    Some(letters.offset())
}

impl Theme {
    /// Words with the searched ones in the selected colour.
    pub fn highlighted(&self, words: &str, query: &str, (lettering, ink): (Lettering, Ink)) -> El {
        let found = matches_of(words, query);
        if found.is_empty() {
            return self.words(words, lettering, ink);
        }
        let selected = self.color(Ink::Selected);
        let spans = found
            .into_iter()
            .map(|range| Span::new(range.start, range.end).color(selected))
            .collect();
        rich(words.to_owned(), spans)
            .font(lettering.style())
            .color(self.color(ink))
            .truncate()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found_in<'a>(text: &'a str, query: &str) -> Vec<&'a str> {
        matches_of(text, query)
            .into_iter()
            .filter_map(|range| text.get(range))
            .collect()
    }

    #[test]
    fn finds_nothing_when_nothing_is_searched_for() {
        // Given a title
        let title = "Love Story";

        // When it is searched for spaces alone
        let found = found_in(title, "  ");

        // Then nothing stands out
        assert_eq!(found, [""; 0]);
    }

    #[test]
    fn finds_a_match_in_any_case_and_keeps_the_title_as_written() {
        // Given a title with capitals
        let title = "Our Love Song";

        // When a small-lettered word is searched for
        let found = matches_of(title, "love");

        // Then it is found where it stands
        assert_eq!(found, vec![4..8]);
    }

    #[test]
    fn finds_every_word_of_the_search() {
        // Given a search of two words
        let query = "love queen";

        // When a title with both is searched
        let found = found_in("Queen of Love", query);

        // Then both are found
        assert_eq!(found, ["Queen", "Love"]);
    }

    #[test]
    fn prefers_the_longest_word() {
        // Given a search whose first word begins the second
        let query = "lo love";

        // When a title is searched
        let found = found_in("Love", query);

        // Then the whole word is found
        assert_eq!(found, ["Love"]);
    }

    #[test]
    fn treats_punctuation_as_plain_text() {
        // Given a search with brackets and a slash
        let query = "(live) [1/2]";

        // When a title is searched
        let found = found_in("Song (Live) [1/2]", query);

        // Then they are found as written
        assert_eq!(found, ["(Live)", "[1/2]"]);
    }

    #[test]
    fn finds_words_beside_letters_of_many_bytes() {
        // Given a title in another script
        let title = "Ænima Älskar Ö";

        // When a word of it is searched for in small letters
        let found = found_in(title, "älskar");

        // Then the letters stay whole
        assert_eq!(found, ["Älskar"]);
    }
}
