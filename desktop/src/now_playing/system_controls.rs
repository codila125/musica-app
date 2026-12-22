//! The song in the system's own controls and on the media keys.

use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;

use rune::{AppHandle, Tx};

use crate::downloads::storage_key;
use crate::music::Track;
use crate::platform::media_controls::{MediaCommand, MediaControls, NowPlaying as SystemSong};
use crate::platform::paths::{digest, file_path, remove_if_present, write_atomic};
use crate::player::Player;
use crate::state::State;
use crate::ui::covers::Fetch;

/// What the controls need from the computer.
#[derive(Clone)]
pub struct SystemParts {
    /// The current cover is kept here as a file, as the system cannot sign in to a server.
    pub folder: PathBuf,
    pub fetch: Arc<Fetch>,
}

impl fmt::Debug for SystemParts {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SystemParts")
            .field("folder", &self.folder)
            .finish_non_exhaustive()
    }
}

/// Empty in pictures and tests, where nothing outside the app is touched.
#[derive(Debug, Default)]
pub struct SystemControls {
    connected: Option<(MediaControls, SystemParts)>,
    /// The song whose cover was asked for, and the file once there is one.
    cover: Option<(String, Option<PathBuf>)>,
}

impl State {
    /// Connects the media keys. Call on the main thread, once the window is there.
    pub fn connect_system_controls(&mut self, handle: AppHandle<Self>, parts: SystemParts) {
        let controls = MediaControls::start(move |command| {
            if command == MediaCommand::Raise {
                handle.open();
            } else {
                handle.update(move |state, tx| state.obey(command, tx));
            }
        });
        match controls {
            Ok(controls) => self.now_playing.system.connected = Some((controls, parts)),
            Err(error) => log::warn!("the media keys are not connected: {error}"),
        }
    }

    /// Does what was pressed outside the app.
    fn obey(&mut self, command: MediaCommand, tx: &mut Tx) {
        match command {
            MediaCommand::Play => self.play(Player::play),
            MediaCommand::Pause => self.play(Player::pause),
            MediaCommand::Toggle => self.play(Player::toggle),
            MediaCommand::Next => self.play(Player::next),
            MediaCommand::Previous => self.play(Player::previous),
            MediaCommand::SeekTo(seconds) => self.seek_to(seconds),
            MediaCommand::Quit => tx.quit(),
            // Only the window can do this; the connection passes it on by itself.
            MediaCommand::Raise => {}
        }
        self.now_playing.pulse.tell_soon();
    }

    /// Shows the song that plays in the system's own controls.
    pub(super) fn tell_system(&mut self) {
        if self.now_playing.system.connected.is_none() {
            return;
        }
        let track = self.playback.player().current_track().cloned();
        let song = track.map(|track| self.system_song(&track));
        let Some((controls, _)) = &mut self.now_playing.system.connected else {
            return;
        };
        let told = match song {
            Some(song) => controls.update(&song),
            None => controls.clear(),
        };
        if let Err(error) = told {
            log::debug!("the system's controls were not updated: {error}");
        }
    }

    fn system_song(&mut self, track: &Track) -> SystemSong {
        let artwork = self.system_cover(track);
        let player = self.playback.player();
        let progress = player.progress(Instant::now());
        SystemSong {
            title: track.title.clone(),
            artist: track.artist.clone(),
            album: track.album.clone(),
            artwork,
            duration: (progress.duration_seconds > 0.0).then_some(progress.duration_seconds),
            position: progress.position_seconds,
            is_playing: player.is_playing(),
        }
    }

    /// The cover as a file. The first question fetches it, and later ones have it.
    fn system_cover(&mut self, track: &Track) -> Option<PathBuf> {
        let system = &mut self.now_playing.system;
        let key = storage_key(track);
        if let Some((_, file)) = system.cover.as_ref().filter(|(known, _)| *known == key) {
            return file.clone();
        }
        let before = system.cover.take().and_then(|(_, file)| file);
        let address = track.artwork_url.clone();
        let own_file = address.as_deref().and_then(file_path);
        system.cover = Some((key.clone(), own_file.clone()));
        let Some((_, parts)) = &system.connected else {
            return own_file;
        };
        if let (Some(address), None) = (address, &own_file) {
            let parts = parts.clone();
            self.executor.run(
                move || write_cover(&parts, &address, before.as_deref()),
                move |state, file, _| state.keep_system_cover(&key, file),
            );
        }
        own_file
    }

    /// Takes the cover unless another song started while it was fetched.
    fn keep_system_cover(&mut self, key: &str, file: Option<PathBuf>) {
        let cover = &mut self.now_playing.system.cover;
        if let Some((_, known)) = cover.as_mut().filter(|(wanted, _)| wanted == key) {
            *known = file;
        }
    }
}

/// Keeps one cover at a time. Its name never tells the address, which can hold a login.
fn write_cover(parts: &SystemParts, address: &str, before: Option<&Path>) -> Option<PathBuf> {
    let bytes = (parts.fetch)(address)?;
    let file = parts.folder.join(digest(address.as_bytes()));
    let written = write_atomic(&file, &bytes);
    // Only a file of ours: a cover from the listener's own music is never in this folder.
    let old = before.filter(|before| before.starts_with(&parts.folder) && *before != file);
    let removed = old.map_or(Ok(()), remove_if_present);
    for error in [written.as_ref().err(), removed.as_ref().err()]
        .into_iter()
        .flatten()
    {
        log::warn!("the cover for the system's controls: {}", error.kind());
    }
    written.is_ok().then_some(file)
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use super::*;
    use crate::now_playing::tests::playing;
    use crate::platform::paths::TestFolder;
    use crate::player::test_support::EngineCall;

    #[test]
    fn plays_and_moves_the_song_from_outside_the_app() {
        // Given a song that plays
        let mut bench = playing(&["a", "b"]);
        let mut tx = Tx::default();
        bench.engine.take_calls();

        // When the media keys pause it, move it and play it on
        for command in [
            MediaCommand::Pause,
            MediaCommand::SeekTo(12.0),
            MediaCommand::Toggle,
        ] {
            bench.state.obey(command, &mut tx);
        }

        // Then the engine did the same
        assert_eq!(
            bench.engine.take_calls(),
            [EngineCall::Pause, EngineCall::Seek(12.0), EngineCall::Play]
        );
    }

    #[test]
    fn keeps_one_cover_and_never_its_address() {
        // Given a cover behind a login, and the one from the song before
        let folder = TestFolder::new();
        let parts = SystemParts {
            folder: folder.path().join("covers"),
            fetch: Arc::new(|_| Some(b"picture".to_vec())),
        };
        let old = write_cover(&parts, "https://host/old?token=secret", None);

        // When the cover of the next song is written
        let new = write_cover(&parts, "https://host/new?token=secret", old.as_deref());

        // Then only that one is left, under a name that says nothing
        let left: Vec<PathBuf> = std::fs::read_dir(&parts.folder)
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(left, [new.unwrap()]);
        assert!(!left[0].to_string_lossy().contains("secret"));
    }
}
