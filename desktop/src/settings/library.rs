//! The folders of music on this computer: choosing, removing and reading them.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use rune::{FileDialogOptions, FileDialogRequest, Tx};

use crate::local_library::ScanReport;
use crate::music::SourceKind;
use crate::state::State;

#[derive(Debug, Default)]
pub struct LibraryStatus {
    /// Scans asked for and not yet answered.
    pub scans_running: u32,
    pub song_count: usize,
    pub problem: Option<String>,
}

/// What went wrong in a scan, in words; `None` when nothing did.
fn problem_of(report: ScanReport) -> Option<String> {
    let plural = |count: usize, word: &str| {
        let ending = if count == 1 { "" } else { "s" };
        format!("{count} {word}{ending}")
    };
    if report.unreadable_folders > 0 {
        let folders = plural(report.unreadable_folders, "folder");
        return Some(format!("Couldn’t open {folders}"));
    }
    (report.failed > 0).then(|| format!("Couldn’t read {}", plural(report.failed, "file")))
}

impl State {
    /// Asks which folders hold music.
    pub fn choose_folders(_: &mut Self, tx: &mut Tx) {
        let options = FileDialogOptions {
            title: "Choose folders with music".to_owned(),
            ..FileDialogOptions::default()
        };
        tx.show_file_dialog(
            FileDialogRequest::open_folders(options),
            |state: &mut Self, answer, tx| match answer {
                Ok(Some(choice)) => state.add_folders(choice.paths, tx),
                Ok(None) => {}
                Err(error) => {
                    log::warn!("the folder chooser did not open: {error}");
                    state.notify_failure("Couldn’t open the folder chooser", tx);
                }
            },
        );
    }

    pub fn add_folders(&mut self, mut chosen: Vec<PathBuf>, tx: &mut Tx) {
        let count = chosen.len();
        // Preferences are JSON, which holds only text: one such name would keep all of them from
        // being saved.
        chosen.retain(|folder| folder.to_str().is_some());
        if chosen.len() < count {
            self.notify_failure("Couldn’t add a folder with an unreadable name", tx);
        }
        let mut folders = self.preferences.music_folders.clone();
        for folder in chosen {
            if !folders.contains(&folder) {
                folders.push(folder);
            }
        }
        self.prefer(|preferences| preferences.music_folders = folders);
        self.rescan_music();
    }

    pub fn remove_folder(&mut self, folder: &Path) {
        self.prefer(|preferences| preferences.music_folders.retain(|kept| kept != folder));
        self.rescan_music();
    }

    /// Reads the folders again, away from the window.
    pub fn rescan_music(&mut self) {
        let library = Arc::clone(&self.services.local_library);
        let folders = self.preferences.music_folders.clone();
        self.settings.library.scans_running += 1;
        self.executor.run(
            move || {
                let report = library.scan(&folders);
                (report, library.song_count())
            },
            Self::scan_finished,
        );
    }

    fn scan_finished(
        &mut self,
        (report, song_count): (io::Result<ScanReport>, usize),
        tx: &mut Tx,
    ) {
        let status = &mut self.settings.library;
        status.scans_running = status.scans_running.saturating_sub(1);
        status.song_count = song_count;
        match report {
            Ok(report) => self.scanned(report),
            Err(error) => {
                log::warn!("the music could not be read: {}", error.kind());
                self.notify_failure("Couldn’t read your music", tx);
            }
        }
    }

    fn scanned(&mut self, report: ScanReport) {
        self.settings.library.problem = problem_of(report);
        let has_folders = !self.preferences.music_folders.is_empty();
        let is_listed = self.sources.get(SourceKind::Local).is_some();
        // Pages load again when the source is refreshed, so only do it for news.
        if report.read + report.removed > 0 || has_folders != is_listed {
            self.refresh_local_source();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::platform::paths::TestFolder;
    use crate::state::testing::Bench;

    fn music_folder() -> TestFolder {
        let folder = TestFolder::new();
        fs::write(folder.path().join("song.mp3"), b"not really a song").expect("written");
        folder
    }

    #[test]
    fn opens_a_chosen_folder_as_a_source_once() {
        // Given a folder holding a song
        let folder = music_folder();
        let mut bench = Bench::new();
        bench.state.open_sources();
        bench.settle();

        // When it is chosen twice
        bench
            .state
            .add_folders(vec![folder.path().to_owned()], &mut Tx::default());
        bench
            .state
            .add_folders(vec![folder.path().to_owned()], &mut Tx::default());
        bench.settle();

        // Then it is listed once and can be played from
        assert_eq!(bench.state.preferences.music_folders.len(), 1);
        assert_eq!(bench.state.sources.active_kind(), Some(SourceKind::Local));
        assert_eq!(bench.state.settings.library.scans_running, 0);
    }

    #[cfg(unix)]
    #[test]
    fn leaves_out_a_folder_whose_name_is_not_text() {
        use std::os::unix::ffi::OsStringExt as _;

        // Given a folder named in an old encoding
        let folder = std::ffi::OsString::from_vec(b"/music/Musique\xE9".to_vec());
        let mut bench = Bench::new();

        // When it is chosen
        let mut tx = Tx::default();
        bench.state.add_folders(vec![folder.into()], &mut tx);

        // Then it is not kept, and the listener is told
        assert_eq!(bench.state.preferences.music_folders.len(), 0);
        assert!(bench.state.notices.current().is_some());
    }

    #[test]
    fn has_no_local_music_once_the_last_folder_is_removed() {
        // Given one chosen folder
        let folder = music_folder();
        let mut bench = Bench::new();
        bench.state.open_sources();
        bench.settle();
        bench
            .state
            .add_folders(vec![folder.path().to_owned()], &mut Tx::default());
        bench.settle();

        // When it is removed
        bench.state.remove_folder(folder.path());
        bench.settle();

        // Then there is nothing left of it, and the file stays
        assert!(bench.state.sources.get(SourceKind::Local).is_none());
        assert_eq!(bench.state.settings.library.song_count, 0);
        assert!(folder.path().join("song.mp3").exists());
    }

    #[test]
    fn says_how_many_folders_could_not_be_opened() {
        // Given a scan that missed two folders
        let report = ScanReport {
            unreadable_folders: 2,
            failed: 1,
            ..ScanReport::default()
        };

        // When it is put into words
        let problem = problem_of(report);

        // Then the folders come first
        assert_eq!(problem.as_deref(), Some("Couldn’t open 2 folders"));
    }
}
