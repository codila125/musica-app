//! Made-up states of this part of the app, for pictures. No network, no real files.

use std::path::PathBuf;

use super::dialogs::Dialog;
use super::servers::ServerCheck;
use crate::intro::Intro;
use crate::music::SourceKind;
use crate::now_playing::scenes::play;
use crate::servers::{ConnectError, Connection};
use crate::shell::tabs::Tab;
use crate::sign_in::Step;
use crate::state::State;
use crate::ui::gallery::Scene;
use crate::ui::palette::{PaletteName, ThemePreference};

fn settings(state: &mut State, palette: PaletteName) {
    state.appearance.preference = ThemePreference::Named(palette);
    state.navigation.select_tab(Tab::Settings);
}

/// Settings with a server, a folder and something kept.
fn filled(state: &mut State, palette: PaletteName) {
    settings(state, palette);
    let login = r#"{"kind":"jellyfin","server_url":"https://music.example.org","user_id":"u",
        "device_id":"d","username":"u","salt":"s","token":"t"}"#;
    if let Ok(connection) = serde_json::from_str::<Connection>(login) {
        state.add_server(connection);
    }
    let count = ServerCheck::Ready(1284);
    state.settings.servers.insert(SourceKind::Jellyfin, count);
    state.preferences.music_folders = vec![PathBuf::from("/home/listener/Music")];
    state.refresh_local_source();
    state.settings.library.song_count = 312;
    state.settings.storage.cache.track_count = 9;
    state.settings.storage.cache.size_bytes = 48_000_000;
}

fn sign_in(state: &mut State, step: Step) {
    settings(state, PaletteName::Sunset);
    state.open_sign_in(SourceKind::Subsonic);
    if let Some(form) = &mut state.sign_in.form {
        "http://music.example.org".clone_into(&mut form.address.edit.text);
        form.step = step;
    }
}

fn sunset(state: &mut State) {
    filled(state, PaletteName::Sunset);
}

fn dusk(state: &mut State) {
    filled(state, PaletteName::Dusk);
}

fn night(state: &mut State) {
    filled(state, PaletteName::Night);
}

/// The player's panel leaves the page less room.
fn beside_player(state: &mut State) {
    play(state, PaletteName::Sunset);
    filled(state, PaletteName::Sunset);
}

fn empty(state: &mut State) {
    settings(state, PaletteName::Night);
}

fn server(state: &mut State) {
    filled(state, PaletteName::Dusk);
    state.settings.dialog = Some(Dialog::Server(SourceKind::Jellyfin));
}

fn warned(state: &mut State) {
    let address = "http://music.example.org".to_owned();
    sign_in(state, Step::Confirming(address));
}

fn refused(state: &mut State) {
    sign_in(state, Step::Failed(ConnectError::InvalidCredentials));
}

fn crash(state: &mut State) {
    settings(state, PaletteName::Night);
    state.crash_report.found = Some("Musica error report".to_owned());
}

const fn intro(state: &mut State) {
    state.intro = Intro::Entering {
        until: f64::INFINITY,
    };
}

pub static SCENES: &[Scene] = &[
    ("page-settings-sunset", sunset),
    ("page-settings-dusk", dusk),
    ("page-settings-night", night),
    ("page-settings-playing", beside_player),
    ("page-settings-empty", empty),
    ("page-settings-server", server),
    ("sign-in", |state| sign_in(state, Step::Editing)),
    ("sign-in-warning", warned),
    ("sign-in-failed", refused),
    ("crash", crash),
    ("intro", intro),
];
