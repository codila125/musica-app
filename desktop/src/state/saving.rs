//! Saving songs for offline listening, as the listener sees it.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use rune::Tx;

use crate::downloads::{CancelToken, Control, DownloadError, Downloads, storage_key};
use crate::lyrics::OnlineLyrics;
use crate::music::{SourceKind, Track};
use crate::platform::paths::file_uri;
use crate::state::State;
use crate::ui::notice::Notice;
use crate::ui::picture_files::Glyph;

/// Where a song stands between the server and this computer.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SaveStatus {
    /// Already a file on this computer, or without anything to download from.
    NotNeeded,
    NotSaved,
    Saving,
    Saved,
}

#[derive(Debug, Default)]
pub struct Saving {
    /// The saved songs, in the order they were saved.
    saved: Vec<Track>,
    /// Their storage keys: every view of the player asks whether its song is saved.
    keys: HashSet<String>,
    running: HashMap<String, CancelToken>,
}

/// Points saved songs at the covers saved with them, which show without a connection.
fn with_saved_covers(mut saved: Vec<Track>, downloads: &Downloads) -> Vec<Track> {
    for track in &mut saved {
        if let Some(cover) = downloads.cover_file(track) {
            track.artwork_url = Some(file_uri(&cover));
        }
    }
    saved
}

fn keys_of(saved: &[Track]) -> HashSet<String> {
    saved.iter().map(storage_key).collect()
}

impl Saving {
    /// Songs that are already saved, for pictures of the app.
    #[cfg(debug_assertions)]
    pub fn of(saved: Vec<Track>) -> Self {
        Self {
            keys: keys_of(&saved),
            saved,
            ..Self::default()
        }
    }

    pub fn saved(&self) -> &[Track] {
        &self.saved
    }

    pub fn status(&self, track: &Track) -> SaveStatus {
        let key = storage_key(track);
        if self.running.contains_key(&key) {
            SaveStatus::Saving
        } else if self.keys.contains(&key) {
            SaveStatus::Saved
        } else if track.uri.starts_with("file://") {
            SaveStatus::NotNeeded
        } else {
            SaveStatus::NotSaved
        }
    }
}

impl State {
    /// Reads the saved songs again. Call at launch and after anything that changes them.
    pub fn refresh_saved(&mut self) {
        let downloads = Arc::clone(&self.services.downloads);
        self.executor.run(
            move || {
                let saved = with_saved_covers(downloads.saved(), &downloads);
                (keys_of(&saved), saved)
            },
            |state, (keys, saved), _| {
                state.saving.keys = keys;
                state.saving.saved = saved;
                state.arrange_offline();
                state.playback.act(crate::player::Player::refresh_next);
                state.index_for_spotlight();
            },
        );
    }

    pub fn save_track(&mut self, track: &Track) {
        if self.saving.status(track) != SaveStatus::NotSaved {
            return;
        }
        let cancel = CancelToken::default();
        let key = storage_key(track);
        self.saving.running.insert(key.clone(), cancel.clone());
        let services = self.services.clone();
        let source = self.source_of(track);
        let online = self.online_lyrics();
        let (wanted, shown) = (track.clone(), track.clone());
        self.executor.run(
            move || {
                let find_lyrics =
                    |track: &Track| services.lyrics.find(track, source.as_deref(), online);
                let control = Control::new(&cancel);
                services.downloads.save(&wanted, &control, find_lyrics)
            },
            move |state, saved, tx| {
                state.saving.running.remove(&key);
                match saved {
                    Ok(_) => state.refresh_saved(),
                    Err(DownloadError::Cancelled) => {}
                    Err(error) => {
                        log::warn!("a song was not saved: {error}");
                        state.notify_save_failure(shown, tx);
                    }
                }
            },
        );
    }

    pub fn cancel_saving(&mut self, track: &Track) {
        if let Some(cancel) = self.saving.running.get(&storage_key(track)) {
            cancel.cancel();
        }
    }

    pub fn remove_saved(&mut self, track: &Track) {
        let downloads = Arc::clone(&self.services.downloads);
        let track = track.clone();
        self.executor.run(
            move || downloads.remove(&track),
            |state, removed, tx| {
                if let Err(error) = removed {
                    log::warn!("a saved song was not removed: {error}");
                    state.notify_failure("Couldn’t remove this download", tx);
                }
                state.refresh_saved();
            },
        );
    }

    fn notify_save_failure(&mut self, track: Track, tx: &mut Tx) {
        let title = format!("Couldn’t download “{}”", track.title);
        let notice =
            Notice::new(Glyph::Error, title).action("Try again", move |state: &mut Self, _| {
                state.save_track(&track);
            });
        self.notices.show(notice, tx);
    }

    /// Tells the listener that something they asked for did not happen.
    pub fn notify_failure(&mut self, title: &str, tx: &mut Tx) {
        self.notices.show(Notice::new(Glyph::Error, title), tx);
    }

    /// The signed-in source `track` came from, even when another one is open.
    pub fn source_of(&self, track: &Track) -> Option<Arc<dyn crate::music::MusicSource>> {
        if track.uri.starts_with("file://") {
            return self.sources.get(SourceKind::Local);
        }
        let mut servers = self.sources.servers();
        let server = servers.find(|server| server.connection.serves(track))?;
        Some(Arc::clone(&server.source))
    }

    pub const fn online_lyrics(&self) -> OnlineLyrics {
        if self.preferences.is_online_lyrics_enabled {
            OnlineLyrics::Allowed
        } else {
            OnlineLyrics::Off
        }
    }
}

#[cfg(test)]
mod tests {
    use super::SaveStatus;
    use crate::music::Track;
    use crate::player::test_support::track;
    use crate::state::testing::Bench;

    #[test]
    fn lists_a_song_once_it_is_saved_and_until_it_is_removed() {
        // Given a server that hands out audio
        let mut bench = Bench::new();
        bench.serve_audio();

        // When a song is saved
        bench.state.save_track(&track("a"));
        let while_saving = bench.state.saving.status(&track("a"));
        bench.settle();
        let after = bench.state.saving.status(&track("a"));

        // Then its status follows, and it leaves the list when removed
        assert_eq!(
            (while_saving, after),
            (SaveStatus::Saving, SaveStatus::Saved)
        );
        bench.state.remove_saved(&track("a"));
        bench.settle();
        assert_eq!(bench.state.saving.saved(), []);
    }

    #[test]
    fn shows_the_cover_that_was_saved_with_a_song() {
        // Given a song with a cover on its server
        let mut bench = Bench::new();
        let song = Track {
            artwork_url: Some("https://host/cover.jpg".to_owned()),
            ..track("a")
        };
        // The song, its lyrics and the cover are asked for in turn.
        for _ in 0..3 {
            bench.serve_audio();
        }

        // When it is saved
        bench.state.save_track(&song);
        bench.settle();

        // Then the list of saved songs has the cover on this computer
        let saved = bench.state.saving.saved().first().unwrap();
        let cover = saved.artwork_url.as_deref().unwrap();
        assert!(cover.starts_with("file://"));
        assert_eq!(bench.state.saving.status(&song), SaveStatus::Saved);
    }

    #[test]
    fn offers_to_try_again_when_a_song_cannot_be_saved() {
        // Given a server that does not answer
        let mut bench = Bench::new();

        // When a song is saved
        bench.state.save_track(&track("a"));
        bench.settle();

        // Then it can be saved again and the listener is told
        assert_eq!(bench.state.saving.status(&track("a")), SaveStatus::NotSaved);
        assert!(bench.state.notices.current().is_some());
    }
}
