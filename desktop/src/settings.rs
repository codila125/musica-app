//! The settings page: where music comes from, how it plays, what is kept and how it looks.

mod dialogs;
pub mod library;
pub mod reveal;
#[cfg(debug_assertions)]
pub mod scenes;
pub mod servers;
mod source_card;
pub mod storage;
pub mod view;
pub mod window;

use std::collections::BTreeMap;

use rune::Tx;

use crate::music::SourceKind;
use crate::shell::tabs::Tab;
use crate::state::State;
use dialogs::Dialog;
use library::LibraryStatus;
use reveal::Reveal;
use servers::{Checker, ServerCheck};
use storage::Storage;
use window::PendingWindow;

#[derive(Debug)]
pub struct Settings {
    /// How the launch found each signed-in server.
    pub servers: BTreeMap<SourceKind, ServerCheck>,
    pub check: Checker,
    pub library: LibraryStatus,
    pub storage: Storage,
    pub dialog: Option<Dialog>,
    pub reveal: Option<Reveal>,
    pub window: PendingWindow,
    /// Whether the page was showing at the last look, to read sizes again on coming back.
    is_shown: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            servers: BTreeMap::new(),
            check: crate::servers::reconnect,
            library: LibraryStatus::default(),
            storage: Storage::default(),
            dialog: None,
            reveal: None,
            window: PendingWindow::default(),
            is_shown: false,
        }
    }
}

impl State {
    /// Runs what settings have waiting. Call from the window's poll.
    pub fn tick_settings(&mut self, now: f64, tx: &mut Tx) -> bool {
        let is_shown = self.navigation.tab() == Tab::Settings;
        if is_shown && !self.settings.is_shown {
            self.refresh_storage();
        }
        self.settings.is_shown = is_shown;
        self.save_window_when_still(now);
        self.advance_reveal(now, tx)
    }
}
