//! Music opened from the file manager, or dropped on the window or the Dock icon.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use rune::{LaunchArgs, Tx};

use crate::music::Track;
use crate::player::{Player, QueueOrigin};
use crate::state::State;

/// The files a command line names. Addresses are left to the system, which hands them over itself.
pub fn named_in(arguments: &[OsString], folder: &Path) -> Vec<PathBuf> {
    let words = arguments.iter().filter(|word| {
        let word = word.to_string_lossy();
        !word.starts_with('-') && !word.contains("://")
    });
    words
        .map(|word| folder.join(word))
        .filter(|path| path.exists())
        .collect()
}

impl State {
    /// Musica was started again, perhaps with files to open.
    pub fn launched_again(&mut self, launch: &LaunchArgs, tx: &mut Tx) {
        self.bring_to_front();
        self.open_named(launch.args(), launch.cwd(), tx);
    }

    pub fn open_named(&mut self, arguments: &[OsString], folder: Option<&Path>, tx: &mut Tx) {
        let files = named_in(arguments, folder.unwrap_or_else(|| Path::new("/")));
        if !files.is_empty() {
            self.open_files(&files, tx);
        }
    }

    /// Plays the files, and adds the folders to the listener's own music.
    pub fn open_files(&mut self, paths: &[PathBuf], tx: &mut Tx) {
        let (folders, files): (Vec<_>, Vec<_>) =
            paths.iter().cloned().partition(|path| path.is_dir());
        if !folders.is_empty() {
            self.add_folders(folders, tx);
        }
        if files.is_empty() {
            return;
        }
        let library = Arc::clone(&self.services.local_library);
        self.executor.run(
            move || library.read_files(&files),
            |state, tracks, tx| {
                let Some(first) = tracks.first().cloned() else {
                    state.notify_failure("Musica can’t play this file", tx);
                    return;
                };
                state.register_queue(QueueOrigin::Files, tracks);
                state.play_file(&first);
            },
        );
    }

    /// Opening the song that plays already leaves it playing.
    fn play_file(&mut self, track: &Track) {
        let player = self.playback.player();
        let is_loaded = player.origin() == Some(&QueueOrigin::Files)
            && (player.current_track()).is_some_and(|current| current.id == track.id);
        if is_loaded {
            self.play(Player::play);
        } else {
            self.play(|player, now| player.toggle_track(track, &QueueOrigin::Files, now));
        }
    }
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;
    use std::fs;
    use std::path::Path;

    use rune::Tx;

    use super::named_in;
    use crate::platform::paths::TestFolder;
    use crate::player::QueueOrigin;
    use crate::state::testing::Bench;

    #[test]
    fn plays_a_file_that_was_opened_with_the_app() {
        // Given a song on this computer that is in none of the music folders
        let folder = TestFolder::new();
        let song = folder.path().join("Evening.mp3");
        let assets = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests-assets");
        fs::copy(assets.join("half-a.mp3"), &song).unwrap();
        let mut bench = Bench::new();

        // When it is opened, and opened again
        bench
            .state
            .open_files(std::slice::from_ref(&song), &mut Tx::default());
        bench.settle();
        bench.state.open_files(&[song], &mut Tx::default());
        bench.settle();

        // Then it plays on
        let player = bench.state.playback.player();
        assert_eq!(player.origin(), Some(&QueueOrigin::Files));
        assert_eq!(player.current_track().unwrap().title, "Evening");
        assert!(player.is_playing());
    }

    #[test]
    fn finds_the_files_a_command_names() {
        // Given a song, and a command with an option, an address and a name that is not there
        let folder = TestFolder::new();
        fs::write(folder.path().join("a.mp3"), "song").unwrap();
        let whole = folder.path().join("a.mp3");
        let words = ["--quiet", "file:///a.mp3", "gone.mp3", "a.mp3"].map(OsString::from);

        // When the command is read in that folder, and elsewhere with the whole path
        let near = named_in(&words, folder.path());
        let far = named_in(&[whole.clone().into()], Path::new("/"));

        // Then only the song is found, both times
        assert_eq!([near, far], [[whole.clone()], [whole]]);
    }

    #[test]
    fn adds_a_dropped_folder_to_the_music() {
        // Given a folder
        let folder = TestFolder::new();
        let mut bench = Bench::new();

        // When it is dropped on the window
        bench
            .state
            .open_files(&[folder.path().to_owned()], &mut Tx::default());
        bench.settle();

        // Then it is one of the music folders
        assert_eq!(bench.state.preferences.music_folders, [folder.path()]);
    }

    #[test]
    fn says_so_when_a_file_is_no_music() {
        // Given a file that is not a song
        let folder = TestFolder::new();
        let file = folder.path().join("letter.txt");
        fs::write(&file, "Dear listener").unwrap();
        let mut bench = Bench::new();

        // When it is opened
        bench.state.open_files(&[file], &mut Tx::default());
        bench.settle();

        // Then the listener is told and nothing plays
        assert!(bench.state.notices.current().is_some());
        assert!(bench.state.playback.player().current_track().is_none());
    }
}
