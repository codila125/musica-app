//! The small player in the macOS menu bar, or in the tray on Linux.

use std::fmt;

use rune::{AppHandle, Tray, TrayError, TrayEvent, TrayIcon, TrayItem, TraySpec};

use super::{Pick, Shown};
use crate::platform::paths::APPLICATION_ID;
use crate::state::State;

const ICON: &[u8] = include_bytes!("../../assets/icons/menu-bar.png");
/// Longer titles would push the menu across the screen.
const LONGEST_LINE: usize = 48;

pub struct MenuBar(Tray);

impl fmt::Debug for MenuBar {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("MenuBar")
    }
}

fn shortened(words: &str) -> String {
    if words.chars().count() <= LONGEST_LINE {
        return words.to_owned();
    }
    let start: String = words.chars().take(LONGEST_LINE - 1).collect();
    format!("{}…", start.trim_end())
}

fn line(words: &str) -> TrayItem {
    TrayItem::Action {
        id: String::new(),
        label: shortened(words),
        enabled: false,
    }
}

fn items(shown: &Shown) -> Vec<TrayItem> {
    let action = |pick: Pick| TrayItem::Action {
        id: pick.id().to_owned(),
        label: pick.label(shown).to_owned(),
        enabled: pick.is_ready(shown),
    };
    let song = shown.track.as_ref().map(|track| {
        let artist = track.artist.as_deref().map(line);
        std::iter::once(line(&track.title)).chain(artist)
    });
    let song = song.into_iter().flatten();
    song.chain([
        action(Pick::Toggle),
        action(Pick::Next),
        action(Pick::Previous),
        action(Pick::Favorite),
        TrayItem::Separator,
        action(Pick::Open),
        action(Pick::Quit),
    ])
    .collect()
}

impl MenuBar {
    fn new(shown: &Shown, handle: AppHandle<State>) -> Result<Self, TrayError> {
        let icon = TrayIcon::from_png(ICON)?.template(true);
        let spec = TraySpec::new(APPLICATION_ID, "Musica", icon)
            .icon_name(APPLICATION_ID)
            .tooltip("Musica")
            .menu(items(shown))
            .menu_on_primary_click(true);
        let tray = Tray::new(spec, move |event| match event {
            TrayEvent::Activate { .. } => handle.open(),
            TrayEvent::Menu(id) => {
                if let Some(pick) = Pick::of_id(&id) {
                    handle.update(move |state, tx| state.pick(pick, tx));
                }
            }
            _ => {}
        })?;
        Ok(Self(tray))
    }

    pub(super) fn show(&self, shown: &Shown) {
        self.0.set_menu(items(shown));
    }
}

impl State {
    /// Shows or takes away the menu bar player, as the listener prefers. Runs on the main thread.
    pub(super) fn arrange_menu_bar(&mut self) {
        self.system.menu_bar = None;
        let handle = self.system.handle.clone();
        let Some(handle) = handle.filter(|_| self.preferences.outside.is_menu_bar_player_enabled)
        else {
            return;
        };
        match MenuBar::new(&self.system.shown, handle) {
            Ok(menu_bar) => self.system.menu_bar = Some(menu_bar),
            Err(error) => log::warn!("there is no menu bar player: {error}"),
        }
    }

    pub fn set_menu_bar_player(&mut self, is_enabled: bool) {
        self.prefer(|preferences| preferences.outside.is_menu_bar_player_enabled = is_enabled);
        self.arrange_menu_bar();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::music::Track;
    use crate::player::test_support::track;

    #[test]
    fn names_the_song_above_its_controls() {
        // Given a song with a very long title
        let shown = Shown {
            track: Some(Arc::new(Track {
                title: "word ".repeat(20),
                artist: Some("The Quiet Hours".to_owned()),
                ..track("a")
            })),
            is_playing: true,
            is_favorite: false,
        };

        // When the menu is made
        let items = items(&shown);

        // Then the title is cut, and the artist and the controls follow
        let expected = [
            line("word word word word word word word word word wo…"),
            line("The Quiet Hours"),
            TrayItem::Action {
                id: "toggle".to_owned(),
                label: "Pause".to_owned(),
                enabled: true,
            },
        ];
        assert_eq!(items.get(..3), Some(expected.as_slice()));
    }

    #[test]
    fn has_an_icon_the_menu_bar_can_draw() {
        // Given the icon in the app
        let icon = TrayIcon::from_png(ICON);

        // When it is decoded
        let is_readable = icon.is_ok();

        // Then it can be drawn
        assert!(is_readable);
    }
}
