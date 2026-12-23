//! The files of the playback cache: how big they are and which to drop first.

use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use crate::platform::paths::remove_if_present;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct CacheStats {
    pub track_count: usize,
    pub size_bytes: u64,
}

#[derive(Debug)]
pub struct Entry {
    pub path: PathBuf,
    pub name: String,
    pub size: u64,
    pub used: SystemTime,
}

impl Entry {
    fn is_partial(&self) -> bool {
        self.path
            .extension()
            .is_some_and(|extension| extension == "part")
    }
}

/// The files directly in `folder`; none when it does not exist yet.
pub fn files(folder: &Path) -> Vec<Entry> {
    let Ok(listing) = fs::read_dir(folder) else {
        return Vec::new();
    };
    listing
        .filter_map(Result::ok)
        .filter_map(|item| {
            let metadata = item.metadata().ok().filter(fs::Metadata::is_file)?;
            Some(Entry {
                path: item.path(),
                name: item.file_name().to_string_lossy().into_owned(),
                size: metadata.len(),
                used: metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH),
            })
        })
        .collect()
}

/// Marks a cached file as used now; its modification time is the record of that.
pub fn touch(path: &Path) {
    let touched = File::options()
        .append(true)
        .open(path)
        .and_then(|file| file.set_modified(SystemTime::now()));
    if let Err(error) = touched
        && error.kind() != std::io::ErrorKind::NotFound
    {
        log::warn!("could not mark a cached song as used: {error}");
    }
}

pub fn stats(folder: &Path) -> CacheStats {
    files(folder)
        .iter()
        .filter(|entry| !entry.is_partial())
        .fold(CacheStats::default(), |stats, entry| CacheStats {
            track_count: stats.track_count + 1,
            size_bytes: stats.size_bytes + entry.size,
        })
}

fn delete(entry: &Entry) {
    if let Err(error) = remove_if_present(&entry.path) {
        log::warn!("could not delete a cached song: {error}");
    }
}

pub fn clear(folder: &Path, protected: &[String]) {
    files(folder)
        .iter()
        .filter(|entry| !protected.contains(&entry.name))
        .for_each(delete);
}

/// Removes the files of transfers that were abandoned.
pub fn remove_partial(folder: &Path, protected: &[String]) {
    files(folder)
        .iter()
        .filter(|entry| entry.is_partial() && !protected.contains(&entry.name))
        .for_each(delete);
}

/// Removes abandoned partial files, then the least recently used songs above the limit.
pub fn prune(folder: &Path, limit_bytes: u64, protected: &[String]) {
    remove_partial(folder, protected);
    let mut complete = files(folder);
    complete.retain(|entry| !entry.is_partial());
    let mut total: u64 = complete.iter().map(|entry| entry.size).sum();
    complete.sort_by_key(|entry| entry.used);
    for entry in complete {
        if total <= limit_bytes {
            break;
        }
        if !protected.contains(&entry.name) {
            total -= entry.size;
            delete(&entry);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::platform::paths::TestFolder;

    /// A file of `size` bytes last used `age` seconds after the epoch.
    fn add(folder: &TestFolder, name: &str, spec: (usize, u64)) {
        let path = folder.path().join(name);
        fs::write(&path, vec![0; spec.0]).expect("written");
        let file = File::options().write(true).open(&path).expect("opened");
        file.set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(spec.1))
            .expect("dated");
    }

    fn names(folder: &TestFolder) -> Vec<String> {
        let mut names: Vec<String> = files(folder.path())
            .into_iter()
            .map(|entry| entry.name)
            .collect();
        names.sort();
        names
    }

    #[test]
    fn drops_the_least_recently_used_first() {
        // Given three songs over a limit that holds two
        let folder = TestFolder::new();
        add(&folder, "old.mp3", (10, 1));
        add(&folder, "new.mp3", (10, 3));
        add(&folder, "middle.mp3", (10, 2));

        // When the cache is pruned
        prune(folder.path(), 20, &[]);

        // Then the oldest is gone
        assert_eq!(names(&folder), ["middle.mp3", "new.mp3"]);
    }

    #[test]
    fn never_drops_a_protected_file() {
        // Given an old song that is playing and a transfer under way
        let folder = TestFolder::new();
        add(&folder, "playing.mp3", (10, 1));
        add(&folder, "other.mp3", (10, 2));
        add(&folder, "next.mp3.part", (10, 1));
        add(&folder, "abandoned.mp3.part", (10, 1));
        let protected = ["playing.mp3".to_owned(), "next.mp3.part".to_owned()];

        // When there is no room at all
        prune(folder.path(), 0, &protected);

        // Then only the protected files are left
        assert_eq!(names(&folder), ["next.mp3.part", "playing.mp3"]);
    }

    #[test]
    fn counts_complete_songs_only() {
        // Given a song and a partial one
        let folder = TestFolder::new();
        add(&folder, "one.mp3", (7, 1));
        add(&folder, "two.mp3.part", (5, 1));

        // When the cache is measured
        let stats = stats(folder.path());

        // Then the partial file does not count
        assert_eq!((stats.track_count, stats.size_bytes), (1, 7));
    }

    #[test]
    fn keeps_a_song_that_was_just_used() {
        // Given two songs, the older of which is played again
        let folder = TestFolder::new();
        add(&folder, "old.mp3", (10, 1));
        add(&folder, "new.mp3", (10, 2));
        touch(&folder.path().join("old.mp3"));

        // When one has to go
        prune(folder.path(), 10, &[]);

        // Then the song just played stays
        assert_eq!(names(&folder), ["old.mp3"]);
    }
}
