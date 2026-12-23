//! Puts the app together: the real disk, keychain, network and sound card around the state.

use std::ffi::OsString;
use std::sync::Arc;

use rune::{AppHandle, WindowPlacement};

use crate::crash_report;
use crate::executor::Executor;
use crate::intro::Intro;
use crate::now_playing::SystemParts;
use crate::platform::audio::silent::SilentAudio;
use crate::platform::audio::{AudioEngine, NativeAudio};
use crate::platform::fetch::{Fetch, UreqFetch};
use crate::platform::keychain::Keychain;
use crate::platform::logger;
use crate::platform::paths::{Paths, file_path};
use crate::preferences::PreferencesFile;
use crate::servers::fetch_bytes;
use crate::settings;
use crate::state::State;
use crate::state::services::Services;
use crate::ui::covers::Covers;

/// The app as the listener left it.
pub fn state(handle: AppHandle<State>) -> State {
    let engine = start_audio(handle.clone());
    let mut state = State::new(Executor::Window(handle), services(), engine);
    state.covers = Covers::new(Arc::new(fetch_cover));
    state.intro = Intro::Pending;
    state.open_sources();
    let downloads = Arc::clone(&state.services.downloads);
    let tidy = move || downloads.remove_unfinished();
    state.executor.run(tidy, |_, (), _| {});
    state.refresh_saved();
    state.load_crash_report();
    if !state.preferences.music_folders.is_empty() {
        state.rescan_music();
    }
    state
}

/// Before the window opens: crashes are written down from here on, and the window opens where
/// it was.
pub fn prepare() -> Option<WindowPlacement> {
    logger::install();
    let paths = Paths::system()?;
    crash_report::install(&paths.data);
    let (_, preferences) = PreferencesFile::open(&paths);
    preferences.window.map(settings::window::placement)
}

/// An empty app that touches nothing, for pictures of it.
pub fn still() -> State {
    State::new(
        Executor::Still,
        services_in(&scratch_paths()),
        Arc::new(SilentAudio),
    )
}

fn services() -> Services {
    let paths = Paths::system().unwrap_or_else(|| {
        log::error!("this account has no home folder, so nothing will be remembered");
        scratch_paths()
    });
    services_in(&paths)
}

fn services_in(paths: &Paths) -> Services {
    let fetch: Arc<dyn Fetch> = Arc::new(UreqFetch);
    Services::open(paths, &fetch, Arc::new(Keychain::system()))
}

fn scratch_paths() -> Paths {
    // Holds no login.
    // nosemgrep: rust.lang.security.temp-dir.temp-dir
    Paths::under(&std::env::temp_dir().join("musica-desktop"))
}

fn start_audio(handle: AppHandle<State>) -> Arc<dyn AudioEngine> {
    let report = move |event| {
        handle.update_if(move |state, tx| state.hear_and_look(event, tx));
    };
    match NativeAudio::start(report) {
        Ok(engine) => Arc::new(engine),
        Err(error) => {
            log::error!("the audio engine did not start: {error}");
            Arc::new(SilentAudio)
        }
    }
}

/// Connects the media keys and the system's own player to the app. Runs on the main thread.
pub fn connect_system_controls(handle: &AppHandle<State>) {
    let folder = Paths::system()
        .unwrap_or_else(scratch_paths)
        .cache
        .join("now-playing");
    let parts = SystemParts {
        folder,
        fetch: Arc::new(fetch_cover),
    };
    let commands = handle.clone();
    let system = handle.clone();
    handle.update(move |state, _| {
        state.connect_system_controls(commands, parts);
        state.connect_system(system);
    });
}

/// Plays the songs the app was started with. A later start hands its own over by itself.
pub fn open_arguments(handle: &AppHandle<State>) {
    // Decides only what is played.
    // nosemgrep: rust.lang.security.args-os.args-os
    let arguments: Vec<OsString> = std::env::args_os().skip(1).collect();
    let folder = std::env::current_dir().ok();
    handle.update(move |state, tx| state.open_named(&arguments, folder.as_deref(), tx));
}

fn fetch_cover(address: &str) -> Option<Vec<u8>> {
    let answer = match file_path(address) {
        Some(path) => std::fs::read(path).map_err(|error| error.kind().to_string()),
        None => fetch_bytes(address).map_err(|error| error.to_string()),
    };
    // The address can hold a login, so only the cause is logged.
    answer
        .inspect_err(|cause| log::debug!("a cover did not load: {cause}"))
        .ok()
}
