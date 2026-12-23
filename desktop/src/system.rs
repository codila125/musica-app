//! Musica outside its own window: the menus, the Dock, the menu bar player, notifications,
//! Spotlight and files opened with the app.

mod files;
mod live_activity;
mod menu_bar;
mod menus;
pub mod notify;
mod spotlight;
pub mod startup;

use std::fmt;
use std::sync::Arc;
use std::time::Instant;

use rune::{AppHandle, Tx};

use crate::music::Track;
use crate::platform::media_controls::MediaCommand;
use crate::state::State;
use menu_bar::MenuBar;

/// What the parts outside the window say about playback.
#[derive(Clone, Debug, Default, PartialEq)]
struct Shown {
    track: Option<Arc<Track>>,
    is_playing: bool,
    is_favorite: bool,
}

/// Unconnected in pictures and tests, where nothing outside the app is touched.
#[derive(Default)]
pub struct System {
    handle: Option<AppHandle<State>>,
    shown: Shown,
    menu_bar: Option<MenuBar>,
    pub is_startup_item: bool,
    pub is_window_focused: bool,
    /// What was picked in Spotlight before it was loaded, and when.
    picked: Option<(String, Instant)>,
}

impl fmt::Debug for System {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("System")
            .field("shown", &self.shown)
            .finish_non_exhaustive()
    }
}

/// How what plays differs from what the system was told last.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Change {
    Song,
    State,
}

/// What can be picked in a menu outside the window.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Pick {
    Toggle,
    Next,
    Previous,
    Favorite,
    Open,
    Quit,
}

impl Pick {
    const ALL: [Self; 6] = [
        Self::Toggle,
        Self::Next,
        Self::Previous,
        Self::Favorite,
        Self::Open,
        Self::Quit,
    ];

    const fn id(self) -> &'static str {
        match self {
            Self::Toggle => "toggle",
            Self::Next => "next",
            Self::Previous => "previous",
            Self::Favorite => "favorite",
            Self::Open => "open",
            Self::Quit => "quit",
        }
    }

    fn of_id(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|pick| pick.id() == id)
    }

    const fn label(self, shown: &Shown) -> &'static str {
        match self {
            Self::Toggle if shown.is_playing => "Pause",
            Self::Toggle => "Play",
            Self::Next => "Next",
            Self::Previous => "Previous",
            Self::Favorite if shown.is_favorite => "Remove from Favorites",
            Self::Favorite => "Add to Favorites",
            Self::Open => "Show Musica",
            Self::Quit => "Quit Musica",
        }
    }

    /// Whether it does anything now: most need a song.
    const fn is_ready(self, shown: &Shown) -> bool {
        matches!(self, Self::Open | Self::Quit) || shown.track.is_some()
    }
}

impl State {
    /// Shows the app's menus and its place in the menu bar. Runs on the main thread.
    pub fn connect_system(&mut self, handle: AppHandle<Self>) {
        self.system.handle = Some(handle);
        self.show_menus();
        self.arrange_menu_bar();
        self.look_up_startup();
        self.index_for_spotlight();
        self.follow_system();
    }

    /// Brings everything outside the window up to date. Cheap while nothing changed, as it runs
    /// whenever the player says something. What happens before the system is connected is told
    /// once it is.
    pub fn follow_system(&mut self) {
        if self.system.handle.is_none() {
            return;
        }
        let Some(change) = self.take_change() else {
            return;
        };
        self.tell_system();
        self.show_live_activity();
        self.show_menus();
        if let Some(menu_bar) = &self.system.menu_bar {
            menu_bar.show(&self.system.shown);
        }
        if change == Change::Song {
            self.announce_song();
        }
    }

    /// What is different from what the system was told last.
    fn take_change(&mut self) -> Option<Change> {
        let player = self.playback.player();
        let track = player.current_track().cloned();
        let shown = Shown {
            is_playing: player.is_playing(),
            is_favorite: (track.as_deref())
                .is_some_and(|track| self.collections.is_favorite(track)),
            track,
        };
        if shown == self.system.shown {
            return None;
        }
        let is_new_song = shown.track != self.system.shown.track;
        self.system.shown = shown;
        Some(if is_new_song {
            Change::Song
        } else {
            Change::State
        })
    }

    fn pick(&mut self, pick: Pick, tx: &mut Tx) {
        match pick {
            Pick::Toggle => self.obey(MediaCommand::Toggle, tx),
            Pick::Next => self.obey(MediaCommand::Next, tx),
            Pick::Previous => self.obey(MediaCommand::Previous, tx),
            Pick::Quit => self.obey(MediaCommand::Quit, tx),
            Pick::Favorite => {
                if let Some(track) = self.playback.player().current_track().cloned() {
                    self.toggle_favorite(&track);
                    self.follow_system();
                }
            }
            Pick::Open => self.bring_to_front(),
        }
    }

    fn bring_to_front(&self) {
        if let Some(handle) = &self.system.handle {
            handle.open();
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use super::{Change, Pick, Shown};
    use crate::now_playing::tests::playing;

    #[test]
    fn offers_only_what_can_be_done_without_a_song() {
        // Given nothing that plays
        let shown = Shown::default();

        // When the picks are looked at
        let ready: Vec<_> = Pick::ALL
            .into_iter()
            .filter(|pick| pick.is_ready(&shown))
            .collect();

        // Then only the window and the way out are left
        assert_eq!(ready, [Pick::Open, Pick::Quit]);
    }

    #[test]
    fn finds_every_pick_by_its_id() {
        // Given the ids the system hands back
        let ids = Pick::ALL.map(Pick::id);

        // When they are read
        let picks = ids.map(Pick::of_id);

        // Then each is what it was
        assert_eq!(picks, Pick::ALL.map(Some));
    }

    #[test]
    fn follows_a_pause_and_a_new_favorite() {
        // Given a song that plays
        let mut bench = playing(&["a", "b"]);

        // When it is paused and liked from the menu bar
        for pick in [Pick::Toggle, Pick::Favorite] {
            bench.state.pick(pick, &mut Tx::default());
        }
        bench.state.take_change();

        // Then the menus say so
        let labels =
            [Pick::Toggle, Pick::Favorite].map(|pick| pick.label(&bench.state.system.shown));
        assert_eq!(labels, ["Play", "Remove from Favorites"]);
    }

    #[test]
    fn keeps_a_song_that_started_before_the_system_was_connected() {
        // Given a song that plays, such as one the app was opened with
        let mut bench = playing(&["a"]);

        // When the system is told what changed for the first time
        bench.state.follow_system();
        let change = bench.state.take_change();

        // Then that song is news, and only once
        assert_eq!(change, Some(Change::Song));
        assert_eq!(bench.state.take_change(), None);
    }
}
