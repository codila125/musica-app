//! Walks the chosen folders and reads what is new in them.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use super::index::Song;
use crate::platform::paths::{digest, remove_if_present, write_atomic};
use crate::platform::tags::{FileTags, read_tags};

const AUDIO_EXTENSIONS: [&str; 9] = [
    "mp3", "flac", "m4a", "aac", "alac", "ogg", "opus", "wav", "aiff",
];

/// How long a cover that no song in the library has is kept.
const COVER_REST: Duration = Duration::from_hours(24);

/// What a scan did.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ScanReport {
    /// Audio files opened because they were new or changed.
    pub read: usize,
    /// Audio files that could not be read.
    pub failed: usize,
    /// Songs that are no longer listed.
    pub removed: usize,
    /// Folders that could not be opened; their songs are kept.
    pub unreadable_folders: usize,
}

struct Found {
    path: PathBuf,
    size: u64,
    modified: u64,
}

#[derive(Default)]
struct Walk {
    files: Vec<Found>,
    unreadable: Vec<PathBuf>,
    /// Real paths of folders already listed, so that links cannot loop.
    visited: BTreeSet<PathBuf>,
}

fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| {
            AUDIO_EXTENSIONS
                .iter()
                .any(|known| extension.eq_ignore_ascii_case(known))
        })
}

fn is_hidden(path: &Path) -> bool {
    path.file_name()
        .is_some_and(|name| name.as_encoded_bytes().starts_with(b"."))
}

fn found(path: PathBuf, metadata: &fs::Metadata) -> Found {
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .and_then(|elapsed| u64::try_from(elapsed.as_nanos()).ok())
        .unwrap_or_default();
    Found {
        path,
        size: metadata.len(),
        modified,
    }
}

impl Walk {
    fn folder(&mut self, folder: &Path) {
        let listing = fs::canonicalize(folder).and_then(|real| {
            if self.visited.insert(real) {
                fs::read_dir(folder).map(Some)
            } else {
                Ok(None)
            }
        });
        match listing {
            Ok(Some(entries)) => {
                for entry in entries.filter_map(Result::ok) {
                    self.entry(entry.path());
                }
            }
            Ok(None) => {}
            Err(error) => {
                log::warn!("a music folder could not be opened: {error}");
                self.unreadable.push(folder.to_owned());
            }
        }
    }

    fn entry(&mut self, path: PathBuf) {
        // The index is JSON, which holds only text.
        if is_hidden(&path) || path.to_str().is_none() {
            return;
        }
        let Ok(metadata) = fs::metadata(&path) else {
            return;
        };
        if metadata.is_dir() {
            self.folder(&path);
        } else if is_audio(&path) {
            self.files.push(found(path, &metadata));
        }
    }
}

/// Saves the cover once however many songs share it, and answers with its file name.
fn keep_cover(picture: &[u8], covers: &Path) -> Option<String> {
    let name = digest(picture);
    let path = covers.join(&name);
    if !path.is_file()
        && let Err(error) = write_atomic(&path, picture)
    {
        log::warn!("a cover could not be kept: {error}");
        return None;
    }
    Some(name)
}

/// Deletes covers no song has any more. Newer ones may belong to files opened one by one.
pub fn remove_unused_covers(songs: &[Song], covers: &Path) {
    let used: BTreeSet<&str> = songs
        .iter()
        .filter_map(|song| song.cover.as_deref())
        .collect();
    let entries = fs::read_dir(covers).into_iter().flatten();
    for entry in entries.filter_map(Result::ok) {
        let is_used = (entry.file_name().to_str()).is_some_and(|name| used.contains(name));
        let written = entry.metadata().and_then(|metadata| metadata.modified());
        let is_old = written.is_ok_and(|time| time.elapsed().is_ok_and(|age| age > COVER_REST));
        if !is_used
            && is_old
            && let Err(error) = remove_if_present(&entry.path())
        {
            log::warn!("an unused cover could not be deleted: {error}");
        }
    }
}

fn title_from_name(path: &Path) -> String {
    path.file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn song(file: Found, tags: FileTags, covers: &Path) -> Song {
    Song {
        id: digest(file.path.as_os_str().as_encoded_bytes()),
        title: tags.title.unwrap_or_else(|| title_from_name(&file.path)),
        cover: tags.cover.and_then(|picture| keep_cover(&picture, covers)),
        path: file.path,
        size: file.size,
        modified: file.modified,
        artist: tags.artist,
        album: tags.album,
        album_artist: tags.album_artist,
        year: tags.year,
        disc_number: tags.disc_number,
        track_number: tags.track_number,
        duration_ms: tags.duration_ms,
        gain_db: tags.gain_db,
    }
}

fn is_unchanged(song: &Song, file: &Found, covers: &Path) -> bool {
    let has_cover = song
        .cover
        .as_ref()
        .is_none_or(|name| covers.join(name).is_file());
    song.size == file.size && song.modified == file.modified && has_cover
}

pub fn read_files(files: &[PathBuf], covers: &Path) -> Vec<Song> {
    let mut walk = Walk::default();
    for file in files {
        walk.entry(file.clone());
    }
    let read = walk.files.into_iter().filter_map(|file| {
        let tags = read_tags(&file.path)
            .inspect_err(|error| log::warn!("a music file could not be read: {error}"))
            .ok()?;
        Some(song(file, tags, covers))
    });
    read.collect()
}

/// The songs now in `folders`, reusing what `known` already says about unchanged files.
pub fn scan(folders: &[PathBuf], known: &[Song], covers: &Path) -> (Vec<Song>, ScanReport) {
    let mut walk = Walk::default();
    for folder in folders {
        walk.folder(folder);
    }
    let mut previous: BTreeMap<&Path, &Song> = known
        .iter()
        .map(|song| (song.path.as_path(), song))
        .collect();
    let mut report = ScanReport {
        unreadable_folders: walk.unreadable.len(),
        ..ScanReport::default()
    };
    let mut songs = Vec::with_capacity(walk.files.len());
    for file in walk.files {
        let known = previous.remove(file.path.as_path());
        match known {
            Some(old) if is_unchanged(old, &file, covers) => songs.push(old.clone()),
            _ => match read_tags(&file.path) {
                Ok(tags) => {
                    report.read += 1;
                    songs.push(song(file, tags, covers));
                }
                Err(error) => {
                    log::warn!("a music file could not be read: {error}");
                    report.failed += 1;
                    report.removed += usize::from(known.is_some());
                }
            },
        }
    }
    for (path, old) in previous {
        if walk
            .unreadable
            .iter()
            .any(|folder| path.starts_with(folder))
        {
            songs.push(old.clone());
        } else {
            report.removed += 1;
        }
    }
    songs.sort_by(|left, right| left.path.cmp(&right.path));
    (songs, report)
}
