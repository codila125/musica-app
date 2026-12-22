//! The saved result of the last scan.

use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::platform::paths::{Stored, read_json, write_json};

/// Raised whenever a scan learns to read something new, so every file is read again.
const VERSION: u32 = 1;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Song {
    pub id: String,
    pub path: PathBuf,
    pub size: u64,
    /// Nanoseconds since 1970 of the file's last change.
    pub modified: u64,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub year: Option<u32>,
    pub disc_number: Option<u32>,
    pub track_number: Option<u32>,
    pub duration_ms: u64,
    pub gain_db: Option<f32>,
    /// File name of the extracted cover.
    pub cover: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct Saved<S> {
    version: u32,
    songs: S,
}

#[derive(Debug)]
pub struct Index {
    path: PathBuf,
}

impl Index {
    pub const fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// Nothing when there is no usable index; the next scan rebuilds it.
    pub fn load(&self) -> Vec<Song> {
        match read_json::<Saved<Vec<Song>>>(&self.path) {
            Ok(Stored::Found(saved)) if saved.version == VERSION => saved.songs,
            Ok(_) => Vec::new(),
            Err(error) => {
                log::warn!("the library index could not be read: {error}");
                Vec::new()
            }
        }
    }

    pub fn save(&self, songs: &[Song]) -> io::Result<()> {
        write_json(
            &self.path,
            &Saved {
                version: VERSION,
                songs,
            },
        )
    }
}
