//! What the listener chose, kept in one JSON file.

use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::music::{SortSelection, SourceKind};
use crate::platform::paths::{Paths, Stored, aside, read_json, write_json};
use crate::player::{PlaybackMode, PlaybackSession};
use crate::ui::palette::ThemePreference;

const FILE_NAME: &str = "preferences.json";
const MEGABYTE: u64 = 1024 * 1024;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LibraryView {
    #[default]
    Tracks,
    Albums,
    Artists,
}

/// How much recently played audio is kept.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CacheLimit {
    #[default]
    Small,
    Medium,
    Large,
}

impl CacheLimit {
    pub const fn bytes(self) -> u64 {
        match self {
            Self::Small => 64 * MEGABYTE,
            Self::Medium => 256 * MEGABYTE,
            Self::Large => 1024 * MEGABYTE,
        }
    }
}

/// Where the window was, in the screen's own pixels.
/// A screen's corner and size, in its own pixels.
pub type ScreenArea = ((i32, i32), (u32, u32));

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct SavedWindow {
    pub position: (i32, i32),
    pub size: (u32, u32),
    pub scale: f64,
    pub is_maximized: bool,
    pub is_full_screen: bool,
    /// The screen it was on: its corner and size.
    pub display: Option<ScreenArea>,
}

/// What Musica does outside its own window.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct OutsidePreferences {
    pub is_menu_bar_player_enabled: bool,
    pub is_song_notification_enabled: bool,
    pub is_live_activity_enabled: bool,
}

impl Default for OutsidePreferences {
    fn default() -> Self {
        Self {
            is_menu_bar_player_enabled: true,
            is_song_notification_enabled: false,
            is_live_activity_enabled: true,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Preferences {
    pub theme: ThemePreference,
    pub source: Option<SourceKind>,
    pub sort_online: SortSelection,
    pub sort_offline: SortSelection,
    pub playback_mode_online: PlaybackMode,
    pub playback_mode_offline: PlaybackMode,
    pub is_normalization_enabled: bool,
    pub is_prefetch_enabled: bool,
    pub cache_limit: CacheLimit,
    pub is_online_lyrics_enabled: bool,
    pub library_view: LibraryView,
    pub playback_session: Option<PlaybackSession>,
    /// 0 is silent, 1 is full.
    pub volume: f32,
    pub music_folders: Vec<PathBuf>,
    pub outside: OutsidePreferences,
    pub window: Option<SavedWindow>,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            theme: ThemePreference::default(),
            source: None,
            sort_online: SortSelection::default(),
            sort_offline: SortSelection::default(),
            playback_mode_online: PlaybackMode::default(),
            playback_mode_offline: PlaybackMode::default(),
            is_normalization_enabled: true,
            is_prefetch_enabled: true,
            cache_limit: CacheLimit::default(),
            is_online_lyrics_enabled: true,
            library_view: LibraryView::default(),
            playback_session: None,
            volume: 1.0,
            music_folders: Vec::new(),
            outside: OutsidePreferences::default(),
            window: None,
        }
    }
}

impl Preferences {
    /// Keeps numbers inside what the app can show.
    const fn bounded(mut self) -> Self {
        self.volume = self.volume.clamp(0.0, 1.0);
        self
    }
}

/// The preferences file. Reading and writing block.
#[derive(Clone, Debug)]
pub struct PreferencesFile {
    path: PathBuf,
    access: Access,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Access {
    ReadWrite,
    /// The file could not be read or kept aside, so writing would destroy it.
    ReadOnly,
}

impl PreferencesFile {
    /// Reads the saved choices; anything missing or unreadable takes its default.
    pub fn open(paths: &Paths) -> (Self, Preferences) {
        let path = paths.config.join(FILE_NAME);
        let (access, preferences) = match read(&path) {
            Ok(preferences) => (Access::ReadWrite, preferences),
            Err(error) => {
                log::error!("preferences cannot be read and will not be changed: {error}");
                (Access::ReadOnly, Preferences::default())
            }
        };
        (Self { path, access }, preferences.bounded())
    }

    pub fn save(&self, preferences: &Preferences) -> io::Result<()> {
        if self.access == Access::ReadOnly {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        write_json(&self.path, preferences)
    }
}

/// Takes each saved value on its own, so one bad value does not lose the others.
fn read(path: &Path) -> io::Result<Preferences> {
    let Stored::Found(saved) = read_json::<Map<String, Value>>(path)? else {
        return Ok(Preferences::default());
    };
    let mut accepted = Map::new();
    let mut preferences = Preferences::default();
    let mut is_partly_damaged = false;
    for (name, value) in saved {
        accepted.insert(name.clone(), value);
        match serde_json::from_value(Value::Object(accepted.clone())) {
            Ok(next) => preferences = next,
            Err(error) => {
                log::warn!("ignoring the saved preference {name}: {error}");
                accepted.remove(&name);
                is_partly_damaged = true;
            }
        }
    }
    if is_partly_damaged {
        std::fs::copy(path, aside(path))?;
    }
    Ok(preferences)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::platform::paths::TestFolder;
    use crate::ui::palette::PaletteName;

    fn open(folder: &TestFolder) -> (PreferencesFile, Preferences) {
        PreferencesFile::open(&Paths::under(folder.path()))
    }

    fn write(folder: &TestFolder, text: &str) {
        let config = Paths::under(folder.path()).config;
        fs::create_dir_all(&config).expect("created");
        fs::write(config.join(FILE_NAME), text).expect("written");
    }

    fn config_files(folder: &TestFolder) -> usize {
        fs::read_dir(Paths::under(folder.path()).config)
            .expect("listed")
            .count()
    }

    #[test]
    fn starts_with_the_phone_apps_defaults() {
        // Given no saved file
        let folder = TestFolder::new();

        // When the preferences are opened
        let (_, preferences) = open(&folder);

        // Then everything is at its default
        assert_eq!(preferences, Preferences::default());
        assert!(preferences.is_online_lyrics_enabled && preferences.is_normalization_enabled);
        assert_eq!(preferences.cache_limit.bytes(), 64 * MEGABYTE);
    }

    #[test]
    fn keeps_choices_between_launches() {
        // Given chosen values
        let folder = TestFolder::new();
        let (file, mut preferences) = open(&folder);
        preferences.theme = ThemePreference::Named(PaletteName::Night);
        preferences.volume = 0.5;
        preferences.music_folders = vec![PathBuf::from("/music")];

        // When they are saved and opened again
        file.save(&preferences).expect("saved");
        let (_, reopened) = open(&folder);

        // Then they are unchanged
        assert_eq!(reopened, preferences);
    }

    #[test]
    fn keeps_a_damaged_file_aside_and_uses_the_defaults() {
        // Given a file that is not JSON
        let folder = TestFolder::new();
        write(&folder, "{oops");

        // When it is opened and then saved over
        let (file, preferences) = open(&folder);
        file.save(&preferences).expect("saved");

        // Then the defaults apply and the damaged text still exists
        assert_eq!(preferences, Preferences::default());
        assert_eq!(config_files(&folder), 2);
    }

    #[test]
    fn loses_only_the_value_it_cannot_read() {
        // Given one unknown theme beside a good volume
        let folder = TestFolder::new();
        write(&folder, r#"{"theme":"purple","volume":0.25}"#);

        // When the file is opened
        let (_, preferences) = open(&folder);

        // Then the volume survives and a copy of the file is kept
        assert_eq!(preferences.theme, ThemePreference::System);
        assert!((preferences.volume - 0.25).abs() < f32::EPSILON);
        assert_eq!(config_files(&folder), 2);
    }

    #[test]
    fn keeps_the_volume_within_bounds() {
        // Given a value the app cannot show
        let folder = TestFolder::new();
        write(&folder, r#"{"volume":4}"#);

        // When the file is opened
        let (_, preferences) = open(&folder);

        // Then it is brought inside the limits
        assert!((preferences.volume - 1.0).abs() < f32::EPSILON);
    }

    #[test]
    fn never_writes_over_a_file_it_could_not_read() {
        // Given a folder where the preferences file should be
        let folder = TestFolder::new();
        let path = Paths::under(folder.path()).config.join(FILE_NAME);
        fs::create_dir_all(&path).expect("created");

        // When preferences are saved
        let (file, preferences) = open(&folder);
        let saved = file.save(&preferences);

        // Then the save is refused
        assert!(saved.is_err());
    }
}
