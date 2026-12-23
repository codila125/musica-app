//! The song in the system's own controls and on the media keys.

use std::fmt;
use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;

use rune::{AppHandle, Tx};

use crate::downloads::storage_key;
use crate::music::Track;
use crate::platform::media_controls::{MediaCommand, MediaControls, NowPlaying as SystemSong};
use crate::platform::paths::{digest, file_path, remove_if_present, write_atomic};
use crate::player::Player;
use crate::state::State;
use crate::ui::covers::Fetch;

static ASKED: AtomicU64 = AtomicU64::new(0);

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
        // Whatever song was loaded when the app was last closed left its cover here.
        if let Err(error) = std::fs::remove_dir_all(&parts.folder)
            && error.kind() != ErrorKind::NotFound
        {
            log::warn!("old covers could not be deleted: {error}");
        }
        match controls {
            Ok(controls) => self.now_playing.system.connected = Some((controls, parts)),
            Err(error) => log::warn!("the media keys are not connected: {error}"),
        }
    }

    /// Does what was pressed outside the app.
    pub fn obey(&mut self, command: MediaCommand, tx: &mut Tx) {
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
    pub fn tell_system(&mut self) {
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
        if let Some((_, parts)) = &system.connected {
            parts.discard(before);
        }
        let address = track.artwork_url.clone();
        let own_file = address.as_deref().and_then(file_path);
        system.cover = Some((key.clone(), own_file.clone()));
        let Some((_, parts)) = &system.connected else {
            return own_file;
        };
        if let (Some(address), None) = (address, &own_file) {
            let parts = parts.clone();
            self.executor.run(
                move || write_cover(&parts, &address),
                move |state, file, _| state.keep_system_cover(&key, file),
            );
        }
        own_file
    }

    /// Takes the cover unless another song started while it was fetched.
    fn keep_system_cover(&mut self, key: &str, file: Option<PathBuf>) {
        let system = &mut self.now_playing.system;
        let is_wanted = (system.cover.as_ref()).is_some_and(|(wanted, _)| wanted == key);
        if is_wanted {
            system.cover = Some((key.to_owned(), file));
        } else if let Some((_, parts)) = &system.connected {
            parts.discard(file);
        }
    }
}

impl SystemParts {
    /// Deletes a cover that is no longer shown. One from the listener's own music is never in this
    /// folder, and stays.
    fn discard(&self, cover: Option<PathBuf>) {
        let Some(file) = cover.filter(|file| file.starts_with(&self.folder)) else {
            return;
        };
        if let Err(error) = remove_if_present(&file) {
            log::warn!("an old cover could not be deleted: {error}");
        }
    }
}

/// Each asking has a file of its own, so that deleting one cover never takes a newer one. Its name never tells the address, which can hold a login.
fn write_cover(parts: &SystemParts, address: &str) -> Option<PathBuf> {
    let bytes = (parts.fetch)(address)?;
    let number = ASKED.fetch_add(1, Ordering::Relaxed);
    let name = digest(address.as_bytes());
    let file = parts.folder.join(format!("{name}-{number}"));
    write_atomic(&file, &bytes)
        .inspect_err(|error| log::warn!("the cover for the system's controls: {}", error.kind()))
        .ok()?;
    Some(file)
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
    fn deletes_only_the_cover_that_was_shown_before() {
        // Given the cover of a song that was left and is played again, behind a login
        let folder = TestFolder::new();
        let parts = SystemParts {
            folder: folder.path().join("covers"),
            fetch: Arc::new(|_| Some(b"picture".to_vec())),
        };
        let address = "https://host/cover?token=secret";
        let old = write_cover(&parts, address);
        let new = write_cover(&parts, address);

        // When the earlier one is no longer shown, nor the listener's own picture
        parts.discard(old);
        let own = folder.path().join("own.jpg");
        std::fs::write(&own, "picture").unwrap();
        parts.discard(Some(own.clone()));

        // Then the newer one is left, under a name that says nothing, and so is the listener's
        assert!(own.exists());
        let left: Vec<PathBuf> = std::fs::read_dir(&parts.folder)
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(left, [new.unwrap()]);
        assert!(!left[0].to_string_lossy().contains("secret"));
    }
}
