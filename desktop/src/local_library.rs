//! Music in the folders the listener chose, indexed so it is read from disk only once.

mod favorites;
mod index;
mod query;
mod scan;
mod source;

use std::io;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use crate::music::Track;
use crate::platform::paths::Paths;
use favorites::Favorites;
use index::{Index, Song};

pub use scan::ScanReport;

/// Scanning blocks and can take a while; listing is answered from memory.
#[derive(Debug)]
pub struct LocalLibrary {
    index: Index,
    covers_folder: PathBuf,
    favorites: Favorites,
    /// Read from disk when they are first asked for, which is never by the window.
    songs: Mutex<Option<Arc<[Song]>>>,
    /// Held for a whole scan, so two never write at once.
    scanning: Mutex<()>,
}

impl LocalLibrary {
    /// Lists what the last scan found.
    pub fn open(paths: &Paths) -> Self {
        let index = Index::new(paths.data.join("library.json"));
        Self {
            index,
            covers_folder: paths.cache.join("covers"),
            favorites: Favorites::new(paths.data.join("device-music-collections.json")),
            songs: Mutex::default(),
            scanning: Mutex::default(),
        }
    }

    pub fn song_count(&self) -> usize {
        self.songs().len()
    }

    fn songs(&self) -> Arc<[Song]> {
        let mut songs = self.songs.lock().unwrap_or_else(PoisonError::into_inner);
        Arc::clone(songs.get_or_insert_with(|| Arc::from(self.index.load())))
    }

    /// The songs in files that need not be in any folder, in the order given.
    pub fn read_files(&self, files: &[PathBuf]) -> Vec<Track> {
        let songs = scan::read_files(files, &self.covers_folder);
        self.to_tracks(&songs.iter().collect::<Vec<_>>())
    }

    /// Brings the index up to date with `folders`, reading only new and changed files.
    pub fn scan(&self, folders: &[PathBuf]) -> io::Result<ScanReport> {
        let _guard = self.scanning.lock().unwrap_or_else(PoisonError::into_inner);
        let (songs, report) = scan::scan(folders, &self.songs(), &self.covers_folder);
        self.index.save(&songs)?;
        scan::remove_unused_covers(&songs, &self.covers_folder);
        *self.songs.lock().unwrap_or_else(PoisonError::into_inner) = Some(Arc::from(songs));
        Ok(report)
    }
}

#[cfg(test)]
mod tests;
