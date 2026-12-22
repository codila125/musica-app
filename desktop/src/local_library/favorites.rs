//! The liked songs of this computer's own music.

use std::io;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};

use crate::platform::paths::{Stored, read_json, write_json};

#[derive(Default, Serialize, Deserialize)]
struct Collections {
    #[serde(default)]
    favorites: Vec<String>,
}

#[derive(Debug)]
pub struct Favorites {
    path: PathBuf,
    /// Held across reading and writing, so no change is lost.
    changing: Mutex<()>,
}

impl Favorites {
    pub fn new(path: PathBuf) -> Self {
        Self {
            path,
            changing: Mutex::default(),
        }
    }

    pub fn ids(&self) -> io::Result<Vec<String>> {
        Ok(match read_json::<Collections>(&self.path)? {
            Stored::Found(collections) => collections.favorites,
            Stored::Missing | Stored::Damaged => Vec::new(),
        })
    }

    pub fn set(&self, track_id: &str, is_favorite: bool) -> io::Result<()> {
        let _guard = self.changing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut favorites = self.ids()?;
        let is_listed = favorites.iter().any(|id| id == track_id);
        match (is_favorite, is_listed) {
            (true, false) => favorites.push(track_id.to_owned()),
            (false, true) => favorites.retain(|id| id != track_id),
            _ => return Ok(()),
        }
        write_json(&self.path, &Collections { favorites })
    }
}
