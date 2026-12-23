//! Keys that work everywhere in the app.

use rune::{Key, KeyEvent};

use super::tabs::Tab;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shortcut {
    OpenTab(Tab),
    Search,
    Back,
}

impl Shortcut {
    /// Command on macOS and Control on Linux with 1 to 4 or F, and Escape on its own.
    pub fn of(event: &KeyEvent) -> Option<Self> {
        if event.key == Key::Escape {
            return Some(Self::Back);
        }
        if event.is_command('f') {
            return Some(Self::Search);
        }
        ('1'..)
            .zip(Tab::ALL)
            .find(|(digit, _)| event.is_command(*digit))
            .map(|(_, tab)| Self::OpenTab(tab))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rune::Mods;

    fn pressed(key: Key, cmd: bool) -> Option<Shortcut> {
        let mods = Mods { cmd, ..Mods::NONE };
        Shortcut::of(&KeyEvent { key, mods })
    }

    #[test]
    fn opens_the_tabs_in_order() {
        // Given the digits of the four tabs, and one more
        let digits = ['1', '2', '3', '4', '5'];

        // When each is pressed with the command key
        let shortcuts = digits.map(|digit| pressed(Key::Command(digit), true));

        // Then four open a tab
        assert_eq!(
            shortcuts,
            [
                Some(Shortcut::OpenTab(Tab::Home)),
                Some(Shortcut::OpenTab(Tab::Offline)),
                Some(Shortcut::OpenTab(Tab::Playlists)),
                Some(Shortcut::OpenTab(Tab::Settings)),
                None,
            ]
        );
    }

    #[test]
    fn leaves_plain_letters_and_digits_alone() {
        // Given keys that are part of a word
        let keys = ["f", "1"];

        // When they are pressed on their own
        let shortcuts = keys.map(|key| pressed(Key::Text(key.to_owned()), false));

        // Then nothing happens
        assert_eq!(shortcuts, [None, None]);
    }

    #[test]
    fn searches_and_goes_back() {
        // Given the command key with F, and Escape
        let find = Key::Command('f');

        // When they are pressed
        let shortcuts = [pressed(find, true), pressed(Key::Escape, false)];

        // Then one searches and the other goes back
        assert_eq!(shortcuts, [Some(Shortcut::Search), Some(Shortcut::Back)]);
    }
}
