//! How large the title of a page is set.

use crate::shell::layout::WindowClass;
use crate::ui::words::Lettering;

/// Two lines hold about this many letters of the larger sizes.
const LONGEST_TITLES: (usize, usize) = (22, 34);

/// Long names are set smaller, so two lines hold most of them and no word is broken.
pub fn title_lettering(title: &str, class: WindowClass) -> Lettering {
    let (largest_word, larger_word) = match class {
        WindowClass::Medium => (8, 11),
        WindowClass::Large => (16, 22),
    };
    let letters = title.chars().count();
    let words = title.split_whitespace().map(|word| word.chars().count());
    let longest_word = words.max().unwrap_or(0);
    if letters <= LONGEST_TITLES.0 && longest_word <= largest_word {
        Lettering::Headline
    } else if letters <= LONGEST_TITLES.1 && longest_word <= larger_word {
        Lettering::Title
    } else {
        Lettering::SongTitle
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sets_long_titles_smaller() {
        // Given a short title, one with a long word, and a very long one
        let titles = [
            "Low",
            "Technicolour",
            "The Rise and Fall of Ziggy Stardust and the Spiders",
        ];

        // When they are set in a narrow and in a wide window
        let narrow = titles.map(|title| title_lettering(title, WindowClass::Medium));
        let wide = titles.map(|title| title_lettering(title, WindowClass::Large));

        // Then only what would not fit is smaller
        let (large, small) = (Lettering::Headline, Lettering::SongTitle);
        assert_eq!(narrow, [large, small, small]);
        assert_eq!(wide, [large, large, small]);
    }
}
