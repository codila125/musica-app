//! The app's own menus, and the ones on its Dock icon.

use rune::{MenuItem, Tx};

use super::{Pick, Shown};
use crate::now_playing::Panel;
use crate::shell::tabs::Tab;
use crate::state::State;

type Act = fn(&mut State, &mut Tx);

const fn act_of(pick: Pick) -> Act {
    match pick {
        Pick::Toggle => |state, tx| state.pick(Pick::Toggle, tx),
        Pick::Next => |state, tx| state.pick(Pick::Next, tx),
        Pick::Previous => |state, tx| state.pick(Pick::Previous, tx),
        Pick::Favorite => |state, tx| state.pick(Pick::Favorite, tx),
        Pick::Open => |state, tx| state.pick(Pick::Open, tx),
        Pick::Quit => |state, tx| state.pick(Pick::Quit, tx),
    }
}

/// The window hears a key first, so a text field keeps the keys it uses.
fn with_keys(item: MenuItem<State>, keys: &str) -> MenuItem<State> {
    match keys.parse() {
        Ok(shortcut) => item.key_equivalent(shortcut).keys_first(),
        Err(_) => item,
    }
}

fn pick_item(pick: Pick, shown: &Shown) -> MenuItem<State> {
    MenuItem::new(pick.label(shown), act_of(pick)).enabled(pick.is_ready(shown))
}

fn playback_items(shown: &Shown) -> Vec<MenuItem<State>> {
    let keys = [
        (Pick::Toggle, None),
        (Pick::Next, Some("super+right")),
        (Pick::Previous, Some("super+left")),
        (Pick::Favorite, None),
    ];
    let picks = keys.map(|(pick, keys)| {
        let item = pick_item(pick, shown).id(pick.id());
        match keys {
            Some(keys) => with_keys(item, keys),
            None => item,
        }
    });
    let panel = |title, keys, act: Act| {
        with_keys(MenuItem::new(title, act), keys).enabled(shown.track.is_some())
    };
    let panels = [
        MenuItem::separator(),
        panel("Show Lyrics", "super+l", |state, tx| {
            state.show_panel(Panel::Lyrics, tx);
        }),
        panel("Show Queue", "super+u", |state, tx| {
            state.show_panel(Panel::Queue, tx);
        }),
    ];
    picks
        .into_iter()
        .chain(panels)
        .map(|item| item.menu("Playback"))
        .collect()
}

fn page_items() -> [MenuItem<State>; 4] {
    let pages: [(Tab, &str, Act); 4] = [
        (Tab::Home, "super+1", |state, _| state.show_tab(Tab::Home)),
        (Tab::Offline, "super+2", |state, _| {
            state.show_tab(Tab::Offline);
        }),
        (Tab::Playlists, "super+3", |state, _| {
            state.show_tab(Tab::Playlists);
        }),
        (Tab::Settings, "super+,", |state, _| {
            state.show_tab(Tab::Settings);
        }),
    ];
    pages.map(|(tab, keys, act)| with_keys(MenuItem::new(tab.label(), act), keys).menu("Go"))
}

pub(super) fn menus(shown: &Shown) -> Vec<MenuItem<State>> {
    let choose_folders: Act = State::choose_folders;
    let add_folder = MenuItem::new("Add Music Folder…", choose_folders).menu("File");
    let dock = [Pick::Toggle, Pick::Next, Pick::Previous].map(|pick| {
        pick_item(pick, shown)
            .id(format!("dock {}", pick.id()))
            .dock()
    });
    std::iter::once(add_folder)
        .chain(playback_items(shown))
        .chain(page_items())
        .chain(dock)
        .collect()
}

impl State {
    /// The app goes on without its window, but its menus still lead there.
    fn show_tab(&mut self, tab: Tab) {
        self.bring_to_front();
        self.close_player();
        self.select_tab(tab);
    }

    fn show_panel(&mut self, panel: Panel, tx: &mut Tx) {
        self.bring_to_front();
        self.open_player(Some(panel), tx);
    }

    pub(super) fn show_menus(&self) {
        let Some(handle) = &self.system.handle else {
            return;
        };
        // Linux has no menu bar of its own outside a few desktops, and says so here.
        if let Err(error) = handle.set_menu(menus(&self.system.shown)) {
            log::debug!("the menus were not changed: {error:?}");
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::player::test_support::track;

    fn titles(shown: &Shown, is_wanted: fn(&MenuItem<State>) -> bool) -> Vec<String> {
        let menus = menus(shown);
        let wanted = menus.iter().filter(|item| is_wanted(item));
        wanted.map(|item| item.title().to_owned()).collect()
    }

    #[test]
    fn offers_the_controls_on_the_dock_icon() {
        // Given a song that plays
        let shown = Shown {
            track: Some(Arc::new(track("a"))),
            is_playing: true,
            is_favorite: false,
        };

        // When the Dock's part is taken
        let dock = titles(&shown, |item| item.item_id().starts_with("dock"));

        // Then the song can be paused and changed
        assert_eq!(dock, ["Pause", "Next", "Previous"]);
    }

    #[test]
    fn greys_out_playback_without_a_song() {
        // Given nothing that plays
        let shown = Shown::default();

        // When what works is taken
        let ready = titles(&shown, |item| item.is_enabled() && !item.title().is_empty());

        // Then folders and pages are left
        assert_eq!(
            ready,
            [
                "Add Music Folder…",
                "Home",
                "Offline",
                "Playlists",
                "Settings"
            ]
        );
    }
}
