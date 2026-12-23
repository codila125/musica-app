//! Lyrics already looked up, kept on disk, including that there were none.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use super::OnlineLyrics;
use crate::downloads::storage_key;
use crate::music::Track;
use crate::platform::paths::{Stored, digest, read_json, remove_if_present, write_json};

const DAY: Duration = Duration::from_hours(24);
const FOUND_LASTS: Duration = Duration::from_hours(30 * 24);
const MISSING_LASTS: Duration = DAY;

#[derive(Debug, PartialEq, Eq)]
pub enum Cached {
    Found(String),
    /// Nothing anywhere; `asked` says whether LRCLIB was among those asked.
    Missing {
        asked: OnlineLyrics,
    },
}

#[derive(Serialize, Deserialize)]
struct Entry {
    lyrics: Option<String>,
    asked_online: bool,
    /// Unix seconds.
    saved_at: u64,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}

fn delete(path: &Path) {
    if let Err(error) = remove_if_present(path) {
        log::warn!("old lyrics could not be deleted: {error}");
    }
}

#[derive(Debug)]
pub struct LyricsCache {
    folder: PathBuf,
}

impl LyricsCache {
    pub const fn new(folder: PathBuf) -> Self {
        Self { folder }
    }

    /// Named after what a search depends on, so retagged songs are looked up again.
    pub fn path(&self, track: &Track) -> PathBuf {
        let identity = serde_json::json!([
            storage_key(track),
            track.title,
            track.artist,
            track.duration_ms
        ]);
        self.folder.join(digest(identity.to_string().as_bytes()))
    }

    pub fn read(&self, track: &Track) -> Option<Cached> {
        let entry = match read_json::<Entry>(&self.path(track)) {
            Ok(Stored::Found(entry)) => entry,
            Ok(Stored::Missing | Stored::Damaged) => return None,
            Err(error) => {
                log::warn!("cached lyrics could not be read: {error}");
                return None;
            }
        };
        let lasts = if entry.lyrics.is_some() {
            FOUND_LASTS
        } else {
            MISSING_LASTS
        };
        if now().saturating_sub(entry.saved_at) >= lasts.as_secs() {
            delete(&self.path(track));
            return None;
        }
        let asked = if entry.asked_online {
            OnlineLyrics::Allowed
        } else {
            OnlineLyrics::Off
        };
        Some(
            entry
                .lyrics
                .map_or(Cached::Missing { asked }, Cached::Found),
        )
    }

    pub fn clear(&self) {
        let entries = std::fs::read_dir(&self.folder).into_iter().flatten();
        for entry in entries.filter_map(Result::ok) {
            delete(&entry.path());
        }
    }

    pub fn write(&self, track: &Track, cached: &Cached) {
        let (lyrics, asked_online) = match cached {
            Cached::Found(lyrics) => (Some(lyrics.clone()), false),
            Cached::Missing { asked } => (None, *asked == OnlineLyrics::Allowed),
        };
        let entry = Entry {
            lyrics,
            asked_online,
            saved_at: now(),
        };
        if let Err(error) = write_json(&self.path(track), &entry) {
            log::warn!("lyrics could not be cached: {error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::paths::TestFolder;

    #[test]
    fn forgets_a_miss_after_a_day_but_keeps_found_words() {
        // Given a miss and found words saved two days ago
        let folder = TestFolder::new();
        let cache = LyricsCache::new(folder.path().to_owned());
        let old = now() - 2 * DAY.as_secs();
        let found = Track {
            title: "found".to_owned(),
            ..Track::default()
        };
        let missing = Track::default();
        for (track, lyrics) in [(&found, Some("words".to_owned())), (&missing, None)] {
            let entry = Entry {
                lyrics,
                asked_online: true,
                saved_at: old,
            };
            write_json(&cache.path(track), &entry).expect("written");
        }

        // When both are read
        let read = (cache.read(&found), cache.read(&missing));

        // Then only the words remain
        assert_eq!(read, (Some(Cached::Found("words".to_owned())), None));
        assert!(cache.path(&found).exists());
        assert!(!cache.path(&missing).exists());
    }

    #[test]
    fn keeps_nothing_once_it_is_cleared() {
        // Given lyrics that were looked up
        let folder = TestFolder::new();
        let cache = LyricsCache::new(folder.path().join("lyrics"));
        cache.write(&Track::default(), &Cached::Found("words".to_owned()));

        // When the cache is cleared
        cache.clear();

        // Then they are gone
        assert_eq!(cache.read(&Track::default()), None);
    }
}
