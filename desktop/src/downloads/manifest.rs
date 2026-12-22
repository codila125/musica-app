//! The list of downloads, with what is needed to show and play each offline.

use std::io;
use std::path::PathBuf;
use std::sync::Arc;

use serde_json::Value;

use super::credentials::{has_credentials, restore, save, without_credentials};
use super::key::storage_key;
use crate::music::Track;
use crate::platform::keychain::SecretStore;
use crate::platform::paths::{Stored, read_json, write_json};

#[derive(Debug)]
pub struct Manifest {
    path: PathBuf,
    secrets: Arc<dyn SecretStore>,
    /// Read once, then shared by every listing.
    tracks: Option<Vec<Track>>,
}

/// A record without these cannot be listed or played.
fn parse(record: Value) -> Option<Track> {
    let is_complete = ["id", "uri", "title", "duration_ms"]
        .iter()
        .all(|field| record.get(field).is_some());
    let track = is_complete.then(|| serde_json::from_value(record))?;
    track
        .inspect_err(|error| log::warn!("ignoring a damaged download record: {error}"))
        .ok()
}

impl Manifest {
    pub const fn new(path: PathBuf, secrets: Arc<dyn SecretStore>) -> Self {
        Self {
            path,
            secrets,
            tracks: None,
        }
    }

    fn load(&self) -> io::Result<Vec<Track>> {
        let Stored::Found(records) = read_json::<Vec<Value>>(&self.path)? else {
            return Ok(Vec::new());
        };
        let tracks: Vec<Track> = records.into_iter().filter_map(parse).collect();
        // A file that still holds logins is cleaned; a failure is retried next time.
        if tracks.iter().any(has_credentials)
            && let Err(error) = self.write(&tracks)
        {
            log::warn!("the downloads file could not be cleaned: {error}");
        }
        Ok(restore(&tracks, self.secrets.as_ref()))
    }

    fn read(&mut self) -> io::Result<Vec<Track>> {
        if let Some(tracks) = &self.tracks {
            return Ok(tracks.clone());
        }
        let tracks = self.load()?;
        self.tracks = Some(tracks.clone());
        Ok(tracks)
    }

    fn write(&self, tracks: &[Track]) -> io::Result<()> {
        save(tracks, self.secrets.as_ref());
        let safe: Vec<Track> = tracks.iter().map(without_credentials).collect();
        write_json(&self.path, &safe)
    }

    pub fn tracks(&mut self) -> Vec<Track> {
        self.read().unwrap_or_else(|error| {
            log::warn!("the downloads file could not be read: {error}");
            Vec::new()
        })
    }

    pub fn find(&mut self, key: &str) -> Option<Track> {
        self.tracks()
            .into_iter()
            .find(|track| storage_key(track) == key)
    }

    /// Adds `track`, or replaces the record of the same audio.
    pub fn put(&mut self, track: Track) -> io::Result<()> {
        let mut tracks = self.read()?;
        let key = storage_key(&track);
        match tracks.iter_mut().find(|saved| storage_key(saved) == key) {
            Some(saved) if *saved == track => return Ok(()),
            Some(saved) => *saved = track,
            None => tracks.push(track),
        }
        self.write(&tracks)?;
        self.tracks = Some(tracks);
        Ok(())
    }

    pub fn remove(&mut self, key: &str) -> io::Result<()> {
        let mut tracks = self.read()?;
        let before = tracks.len();
        tracks.retain(|track| storage_key(track) != key);
        if tracks.len() != before {
            self.write(&tracks)?;
            self.tracks = Some(tracks);
        }
        Ok(())
    }
}
