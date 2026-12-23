//! Everything the window shows, in one value. Each feature owns its own part.

pub mod collections;
pub mod paged_list;
pub mod playback;
pub mod saving;
pub mod services;
pub mod sources;
#[cfg(test)]
pub mod testing;

use std::sync::Arc;

use collections::Collections;
use playback::Playback;
use saving::Saving;
use services::Services;
use sources::Sources;

use crate::crash_report::CrashReport;
use crate::executor::Executor;
use crate::home::Home;
use crate::intro::Intro;
use crate::library::Library;
use crate::now_playing::NowPlaying;
use crate::offline::Offline;
use crate::platform::audio::AudioEngine;
use crate::playlists::Playlists;
use crate::preferences::Preferences;
use crate::settings::Settings;
use crate::shell::navigation::Navigation;
use crate::shell::route::Route;
use crate::sign_in::SignIn;
use crate::system::System;
use crate::track_menu::TrackMenu;
use crate::ui::covers::Covers;
use crate::ui::notice::Notices;
use crate::ui::theme::Appearance;

#[derive(Debug)]
pub struct State {
    pub executor: Executor,
    pub services: Services,
    /// Change these through [`Self::prefer`], which also saves them.
    pub preferences: Preferences,
    pub sources: Sources,
    pub playback: Playback,
    pub collections: Collections,
    pub saving: Saving,
    pub now_playing: NowPlaying,
    pub settings: Settings,
    pub system: System,
    pub sign_in: SignIn,
    pub intro: Intro,
    pub crash_report: CrashReport,
    pub covers: Covers,
    pub appearance: Appearance,
    pub navigation: Navigation<Route>,
    pub notices: Notices<Self>,
    pub home: Home,
    pub library: Library,
    pub playlists: Playlists,
    pub offline: Offline,
    pub track_menu: TrackMenu,
    #[cfg(debug_assertions)]
    pub gallery: Option<crate::ui::gallery::Gallery>,
}

impl State {
    pub fn new(executor: Executor, services: Services, engine: Arc<dyn AudioEngine>) -> Self {
        let preferences = services.preferences.latest();
        let mut playback = Playback::new(&services, engine);
        playback.adopt(&preferences);
        Self {
            executor,
            sources: Sources::default(),
            playback,
            collections: Collections::default(),
            saving: Saving::default(),
            now_playing: NowPlaying::default(),
            settings: Settings::default(),
            system: System::default(),
            sign_in: SignIn::default(),
            intro: Intro::default(),
            crash_report: CrashReport::default(),
            covers: Covers::default(),
            appearance: Appearance::new(preferences.theme),
            navigation: Navigation::default(),
            notices: Notices::default(),
            home: Home::default(),
            library: Library::default(),
            playlists: Playlists::default(),
            offline: Offline::default(),
            track_menu: TrackMenu::default(),
            #[cfg(debug_assertions)]
            gallery: None,
            preferences,
            services,
        }
    }

    /// Whether pictures were lost while nobody looked, and drawing again would bring them back.
    pub fn has_lost_pictures(&self) -> bool {
        let has_lost_textures = self.appearance.has_lost_pictures();
        self.covers.has_lost_some() || has_lost_textures
    }

    /// Changes what the listener prefers and saves it.
    pub fn prefer(&mut self, change: impl FnOnce(&mut Preferences)) {
        change(&mut self.preferences);
        let store = Arc::clone(&self.services.preferences);
        store.keep(&self.preferences);
        self.executor.run(move || store.write(), |_, (), _| {});
    }
}

#[cfg(test)]
mod tests {
    use super::testing::Bench;
    use crate::preferences::Preferences;

    #[test]
    fn saves_a_changed_preference_for_the_next_launch() {
        // Given a running app
        let mut bench = Bench::new();

        // When the listener turns the volume down
        bench.state.prefer(|preferences| preferences.volume = 0.5);

        // Then the next launch starts with it
        let expected = Preferences {
            volume: 0.5,
            ..Preferences::default()
        };
        assert_eq!(bench.relaunch().state.preferences, expected);
    }
}
