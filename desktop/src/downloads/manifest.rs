//! The list of downloads, with what is needed to show and play each offline.

use std::io;
use std::path::PathBuf;
use std::sync::Arc;

use serde_json::Value;

use super::credentials::{forget, has_credentials, restore, save, without_credentials};
use super::key::storage_key;
use crate::music::Track;
use crate::platform::keychain::SecretStore;
use crate::platform::paths::{Stored, read_json, write_json};

#[derive(Debug)]
pub struct Manifest {
    path: PathBuf,
    secrets: Arc<dyn SecretStore>,
    /// Read once, then shared by every listing.
    entries: Option<Vec<Entry>>,
}

/// A saved song, and the key its files are named after.
#[derive(Clone, Debug)]
struct Entry {
    key: String,
    track: Track,
}

impl Entry {
    fn new(track: Track) -> Self {
        Self {
            key: storage_key(&track),
            track,
        }
    }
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
            entries: None,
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

    fn read(&mut self) -> io::Result<&mut Vec<Entry>> {
        let entries = match self.entries.take() {
            Some(entries) => entries,
            None => self.load()?.into_iter().map(Entry::new).collect(),
        };
        Ok(self.entries.insert(entries))
    }

    fn write(&self, tracks: &[Track]) -> io::Result<()> {
        save(tracks, self.secrets.as_ref());
        let safe: Vec<Track> = tracks.iter().map(without_credentials).collect();
        write_json(&self.path, &safe)
    }

    /// Writes the changed list, and only then takes it over.
    fn replace(&mut self, entries: Vec<Entry>) -> io::Result<()> {
        let tracks: Vec<Track> = entries.iter().map(|entry| entry.track.clone()).collect();
        self.write(&tracks)?;
        self.entries = Some(entries);
        Ok(())
    }

    pub fn tracks(&mut self) -> Vec<Track> {
        match self.read() {
            Ok(entries) => entries.iter().map(|entry| entry.track.clone()).collect(),
            Err(error) => {
                log::warn!("the downloads file could not be read: {error}");
                Vec::new()
            }
        }
    }

    pub fn find(&mut self, key: &str) -> Option<Track> {
        if let Err(error) = self.read() {
            log::warn!("the downloads file could not be read: {error}");
        }
        self.known(key).cloned()
    }

    /// Like [`Self::find`], but only among what was read already.
    pub fn known(&self, key: &str) -> Option<&Track> {
        let mut entries = self.entries.iter().flatten();
        entries
            .find(|entry| entry.key == key)
            .map(|entry| &entry.track)
    }

    /// Adds `track`, or replaces the record of the same audio.
    pub fn put(&mut self, track: Track) -> io::Result<()> {
        let mut entries = self.read()?.clone();
        let added = Entry::new(track);
        match entries.iter_mut().find(|saved| saved.key == added.key) {
            Some(saved) if saved.track == added.track => return Ok(()),
            Some(saved) => *saved = added,
            None => entries.push(added),
        }
        self.replace(entries)
    }

    pub fn remove(&mut self, key: &str) -> io::Result<()> {
        let mut entries = self.read()?.clone();
        let before = entries.len();
        entries.retain(|entry| entry.key != key);
        if entries.len() == before {
            return Ok(());
        }
        self.replace(entries)
    }

    pub fn forget_logins(&mut self, is_theirs: impl Fn(&Track) -> bool) -> io::Result<()> {
        let mut entries = self.read()?.clone();
        let theirs = entries.iter_mut().filter(|entry| is_theirs(&entry.track));
        let mut forgotten = Vec::new();
        for entry in theirs {
            entry.track = without_credentials(&entry.track);
            forgotten.push(entry.track.clone());
        }
        if forgotten.is_empty() {
            return Ok(());
        }
        forget(&forgotten, self.secrets.as_ref());
        self.replace(entries)
    }
}
