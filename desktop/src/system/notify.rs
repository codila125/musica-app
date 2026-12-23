//! A notification when another song starts while the listener is elsewhere.

use rune::Tx;
use rune_notify::{Notification, Permission};

use crate::state::State;

/// One for all songs, so each replaces the one before.
const SONG_NOTIFICATION: &str = "song";

impl State {
    /// Turns song notifications on or off, asking the system first.
    pub fn set_song_notifications(&mut self, is_enabled: bool) {
        self.prefer(|preferences| preferences.outside.is_song_notification_enabled = is_enabled);
        let handle = self.system.handle.clone();
        let Some(handle) = handle.filter(|_| is_enabled) else {
            return;
        };
        rune_notify::request_permission(move |permission| {
            if permission == Permission::Denied {
                handle.update(Self::song_notifications_denied);
            }
        });
    }

    fn song_notifications_denied(&mut self, tx: &mut Tx) {
        self.prefer(|preferences| preferences.outside.is_song_notification_enabled = false);
        self.notify_failure("Allow notifications for Musica in your settings", tx);
    }

    fn is_in_front(&self) -> bool {
        // Only a Mac app can be in front without a window, and only there the system says so.
        rune_notify::app_focused() || (cfg!(target_os = "linux") && self.system.is_window_focused)
    }

    pub(super) fn announce_song(&self) {
        let is_wanted = self.preferences.outside.is_song_notification_enabled
            && self.system.shown.is_playing
            && !self.is_in_front();
        let Some(track) = self.system.shown.track.as_ref().filter(|_| is_wanted) else {
            return;
        };
        let artist = track.artist.clone().unwrap_or_default();
        let notification = Notification::new(SONG_NOTIFICATION, &track.title)
            .body(artist)
            .sound(false);
        if !rune_notify::post(&notification) {
            log::debug!("the song was not announced");
        }
    }
}
