//! The song that plays as a Live Activity in the macOS menu bar.

use std::time::Instant;

use musica_live_activity::Song;

use crate::state::State;

impl State {
    /// Whether settings offer it: only macOS 27.3 and later have it.
    pub fn has_live_activities(&self) -> bool {
        self.system.handle.is_some() && musica_live_activity::is_available()
    }

    /// Call after a jump too, as the bar in it moves by itself.
    pub fn show_live_activity(&self) {
        if self.system.handle.is_none() {
            return;
        }
        let is_wanted = self.preferences.outside.is_live_activity_enabled;
        let Some(track) = self.system.shown.track.as_ref().filter(|_| is_wanted) else {
            musica_live_activity::end();
            return;
        };
        let progress = self.playback.player().progress(Instant::now());
        musica_live_activity::show(&Song {
            title: &track.title,
            artist: track.artist.as_deref().unwrap_or_default(),
            position_seconds: progress.position_seconds,
            duration_seconds: progress.duration_seconds,
            is_playing: self.system.shown.is_playing,
        });
    }

    pub fn set_live_activity(&mut self, is_enabled: bool) {
        self.prefer(|preferences| preferences.outside.is_live_activity_enabled = is_enabled);
        self.show_live_activity();
    }
}
