//! Keys that play music from anywhere in the app.

use rune::{Key, KeyEvent, Tx};

use super::Panel;
use crate::player::Player;
use crate::state::State;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlayerKey {
    Toggle,
    Previous,
    Next,
    Louder,
    Quieter,
    Lyrics,
    Queue,
}

impl PlayerKey {
    /// Space on its own, and arrows, L and U with Command on macOS or Control on Linux.
    pub fn of(event: &KeyEvent) -> Option<Self> {
        // Rune calls Control on Linux `cmd` too.
        let is_command = event.mods.cmd;
        match &event.key {
            Key::Text(text) if text == " " && !is_command => Some(Self::Toggle),
            Key::Left if is_command => Some(Self::Previous),
            Key::Right if is_command => Some(Self::Next),
            Key::Up if is_command => Some(Self::Louder),
            Key::Down if is_command => Some(Self::Quieter),
            _ if event.is_command('l') => Some(Self::Lyrics),
            _ if event.is_command('u') => Some(Self::Queue),
            _ => None,
        }
    }
}

impl State {
    /// Answers whether the key was for the player. Words being typed keep their keys.
    pub fn press_player_key(&mut self, event: &KeyEvent, tx: &mut Tx) -> bool {
        if tx.text_focused() || self.playback.player().current_track().is_none() {
            return false;
        }
        let Some(key) = PlayerKey::of(event) else {
            return false;
        };
        match key {
            PlayerKey::Toggle => self.play(Player::toggle),
            PlayerKey::Previous => self.play(Player::previous),
            PlayerKey::Next => self.play(Player::next),
            PlayerKey::Louder => self.step_volume(1, tx),
            PlayerKey::Quieter => self.step_volume(-1, tx),
            PlayerKey::Lyrics => self.toggle_panel(Panel::Lyrics, tx),
            PlayerKey::Queue => self.toggle_panel(Panel::Queue, tx),
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use rune::{Key, KeyEvent, Mods};

    use super::PlayerKey;

    fn key_with(key: Key, cmd: bool) -> KeyEvent {
        let mods = Mods { cmd, ..Mods::NONE };
        KeyEvent { key, mods }
    }

    #[test]
    fn knows_the_keys_that_belong_to_the_player() {
        // Given the keys of the player, all but Space with the command key
        let space = key_with(Key::Text(" ".to_owned()), false);
        let others = [Key::Left, Key::Right, Key::Up, Key::Command('l')];

        // When they are pressed
        let meanings = others.map(|key| PlayerKey::of(&key_with(key, true)));

        // Then each has its meaning
        assert_eq!(PlayerKey::of(&space), Some(PlayerKey::Toggle));
        let expected = [
            PlayerKey::Previous,
            PlayerKey::Next,
            PlayerKey::Louder,
            PlayerKey::Lyrics,
        ];
        assert_eq!(meanings, expected.map(Some));
    }

    #[test]
    fn leaves_plain_arrows_to_the_page() {
        // Given an arrow key on its own
        let arrow = key_with(Key::Down, false);

        // When it is pressed
        let meaning = PlayerKey::of(&arrow);

        // Then the player does not take it
        assert_eq!(meaning, None);
    }
}
