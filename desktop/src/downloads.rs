//! Tracks kept on this computer: the ones saved to listen to offline, and a cache of recently
//! played audio that stays under a size limit. Every call blocks.

mod cache;
mod credentials;
mod key;
mod manifest;
pub mod prefetch;
mod transfer;

use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

pub use cache::CacheStats;
pub use key::storage_key;
pub use transfer::{CancelToken, Control};

use crate::music::Track;
use crate::music::cover_address::{LARGEST_COVER, sized_address};
use crate::platform::fetch::Fetch;
use crate::platform::keychain::SecretStore;
use crate::platform::paths::{Paths, file_path, file_uri, remove_if_present, sibling};
use key::file_name;
use manifest::Manifest;
use transfer::{Order, Priority, Transfers};

/// Far more than any song: hours of the largest sound there is.
const MOST_AUDIO_BYTES: u64 = 4 * 1024 * 1024 * 1024;
const MOST_COVER_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DownloadError {
    Cancelled,
    Unreachable,
    /// The server answered with a failure or with something that is not audio.
    Refused,
    /// The transfer ended before all of the audio arrived.
    Incomplete,
    Disk(io::ErrorKind),
}

impl fmt::Display for DownloadError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Cancelled => "the download was cancelled",
            Self::Unreachable => "the server did not answer",
            Self::Refused => "the server did not send the song",
            Self::Incomplete => "the song arrived incomplete",
            Self::Disk(_) => "the song could not be written to this computer",
        })
    }
}

impl std::error::Error for DownloadError {}

impl From<io::Error> for DownloadError {
    fn from(error: io::Error) -> Self {
        Self::Disk(error.kind())
    }
}

#[derive(Debug)]
pub struct Downloads {
    saved_folder: PathBuf,
    cache_folder: PathBuf,
    manifest: Mutex<Manifest>,
    fetch: Arc<dyn Fetch>,
    transfers: Transfers,
    /// The file name of the track being played, which is never evicted.
    active: Mutex<Option<String>>,
}

/// A thread that panicked while holding one of these left nothing half changed.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Downloads {
    pub fn new(paths: &Paths, fetch: Arc<dyn Fetch>, secrets: Arc<dyn SecretStore>) -> Self {
        Self {
            saved_folder: paths.data.join("downloads"),
            cache_folder: paths.cache.join("tracks"),
            manifest: Mutex::new(Manifest::new(paths.data.join("downloads.json"), secrets)),
            fetch,
            transfers: Transfers::default(),
            active: Mutex::default(),
        }
    }

    fn saved_path(&self, track: &Track) -> PathBuf {
        self.saved_folder.join(file_name(track))
    }

    fn cache_path(&self, track: &Track) -> PathBuf {
        self.cache_folder.join(file_name(track))
    }

    fn cover_path(&self, track: &Track) -> PathBuf {
        self.saved_folder
            .join(format!("{}.cover", storage_key(track)))
    }

    /// The audio of `track` on this computer: its saved copy, else its cached one.
    pub fn local_file(&self, track: &Track) -> Option<PathBuf> {
        let saved = self.saved_path(track);
        if saved.is_file() {
            return Some(saved);
        }
        if let Some(saved) = self.saved_in_another_format(track) {
            return Some(saved);
        }
        let cached = self.cache_path(track);
        cached.is_file().then(|| {
            cache::touch(&cached);
            cached
        })
    }

    /// A server may have converted a song since it was saved: the copy is named after the format
    /// it had. Never waits, as the window asks this too.
    fn saved_in_another_format(&self, track: &Track) -> Option<PathBuf> {
        let manifest = self.manifest.try_lock().ok()?;
        let path = self.saved_path(manifest.known(&storage_key(track))?);
        drop(manifest);
        path.is_file().then_some(path)
    }

    /// The saved cover picture of a downloaded track.
    pub fn cover_file(&self, track: &Track) -> Option<PathBuf> {
        Some(self.cover_path(track)).filter(|path| path.is_file())
    }

    /// Every track saved for offline listening whose audio is still there.
    pub fn saved(&self) -> Vec<Track> {
        let tracks = lock(&self.manifest).tracks();
        tracks
            .into_iter()
            .filter(|track| self.saved_path(track).is_file())
            .collect()
    }

    pub fn mark_active(&self, track: Option<&Track>) {
        *lock(&self.active) = track.map(file_name);
    }

    /// Puts `track` in the cache and answers with the file to play.
    pub fn cache(&self, track: &Track, control: &Control<'_>) -> Result<PathBuf, DownloadError> {
        if let Some(path) = self.local_file(track) {
            return Ok(path);
        }
        let claim = self.transfers.claim(&file_name(track), control)?;
        if let Some(path) = self.local_file(track) {
            return Ok(path);
        }
        let destination = self.cache_path(track);
        let guarded = control.unless_adopted(&claim);
        self.transfers.run(Priority::Prefetch, &guarded, || {
            self.publish(audio(&track.uri, &destination), &guarded)
        })?;
        Ok(destination)
    }

    /// Saves `track` for offline listening. `lyrics` is asked for words the track does not carry.
    pub fn save(
        &self,
        track: &Track,
        control: &Control<'_>,
        lyrics: impl FnOnce(&Track) -> Option<String>,
    ) -> Result<PathBuf, DownloadError> {
        let name = file_name(track);
        // A prefetch of this track now serves the listener, so it must not be cancelled.
        self.transfers.adopt(&name);
        let _claim = self.transfers.claim(&name, control)?;
        let destination = self.saved_path(track);
        if !destination.is_file() {
            let source = self.local_file(track);
            let uri = source.map_or_else(|| track.uri.clone(), |path| file_uri(&path));
            self.transfers.run(Priority::Save, control, || {
                self.publish(audio(&uri, &destination), control)
            })?;
        }
        self.remember(track, lyrics)?;
        self.save_cover(track);
        Ok(destination)
    }

    fn remember(
        &self,
        track: &Track,
        lyrics: impl FnOnce(&Track) -> Option<String>,
    ) -> Result<(), DownloadError> {
        let known = lock(&self.manifest).find(&storage_key(track));
        if known
            .as_ref()
            .is_some_and(|saved| saved.lyrics.is_some() && track.lyrics.is_none())
        {
            return Ok(());
        }
        let mut saved = track.clone();
        saved.downloaded_at = known
            .and_then(|saved| saved.downloaded_at)
            .or(track.downloaded_at)
            .or_else(now_seconds);
        // Looking for lyrics can take a while, and the song has to be listed if the app quits.
        lock(&self.manifest).put(saved.clone())?;
        if track.lyrics.is_none()
            && let Some(found) = lyrics(track)
        {
            saved.lyrics = Some(found);
            lock(&self.manifest).put(saved)?;
        }
        Ok(())
    }

    /// A missing cover does not make a download fail.
    fn save_cover(&self, track: &Track) {
        let destination = self.cover_path(track);
        let Some(address) = track.artwork_url.as_deref() else {
            return;
        };
        if destination.is_file() {
            return;
        }
        let quiet = CancelToken::default();
        // Lists show it small, but the full player as large as it gets.
        let order = Order {
            uri: &sized_address(address, LARGEST_COVER),
            destination: &destination,
            most_bytes: MOST_COVER_BYTES,
        };
        if let Err(error) = self.publish(order, &Control::new(&quiet)) {
            log::warn!("a cover could not be saved: {error}");
        }
    }

    /// Copies or fetches a file beside its destination and moves it there only when complete.
    fn publish(&self, order: Order<'_>, control: &Control<'_>) -> Result<(), DownloadError> {
        if let Some(folder) = order.destination.parent() {
            fs::create_dir_all(folder)?;
        }
        let partial = sibling(order.destination, "part");
        let beside = Order {
            destination: &partial,
            ..order
        };
        let received = match file_path(order.uri) {
            Some(source) => transfer::copy_file(&source, &partial, control),
            None => transfer::fetch_file(self.fetch.as_ref(), beside, control),
        };
        let published = received.and_then(|()| Ok(fs::rename(&partial, order.destination)?));
        if published.is_err() {
            remove_if_present(&partial)?;
        }
        published
    }

    /// Takes `track` out of offline storage.
    pub fn remove(&self, track: &Track) -> Result<(), DownloadError> {
        let key = storage_key(track);
        let recorded = lock(&self.manifest).find(&key);
        let formats = recorded.iter().chain(std::iter::once(track));
        for copy in formats {
            remove_if_present(&self.saved_path(copy))?;
        }
        remove_if_present(&self.cover_path(track))?;
        lock(&self.manifest).remove(&key)?;
        Ok(())
    }

    /// Deletes what saves left half done when the app was closed.
    pub fn remove_unfinished(&self) {
        cache::remove_partial(&self.saved_folder, &self.protected());
    }

    /// Forgets the logins of the saved songs `is_theirs` picks. They still play from their files.
    pub fn forget_logins(&self, is_theirs: impl Fn(&Track) -> bool) -> Result<(), DownloadError> {
        Ok(lock(&self.manifest).forget_logins(is_theirs)?)
    }

    /// The bytes used by everything saved for offline listening.
    pub fn saved_size_bytes(&self) -> u64 {
        cache::files(&self.saved_folder)
            .iter()
            .map(|file| file.size)
            .sum()
    }

    pub fn cache_stats(&self) -> CacheStats {
        cache::stats(&self.cache_folder)
    }

    /// Empties the cache, except for the track being played and transfers under way.
    pub fn clear_cache(&self) {
        cache::clear(&self.cache_folder, &self.protected());
    }

    /// Drops the least recently used audio until the cache fits in `limit_bytes`.
    /// `keep` counts as used just now.
    pub fn prune(&self, keep: &[Track], limit_bytes: u64) {
        for track in keep {
            cache::touch(&self.cache_path(track));
        }
        cache::prune(&self.cache_folder, limit_bytes, &self.protected());
    }

    /// File names the cache must not delete.
    fn protected(&self) -> Vec<String> {
        let mut names = self.transfers.names();
        let partial: Vec<String> = names.iter().map(|name| format!("{name}.part")).collect();
        names.extend(partial);
        names.extend(lock(&self.active).clone());
        names
    }
}

const fn audio<'a>(uri: &'a str, destination: &'a Path) -> Order<'a> {
    Order {
        uri,
        destination,
        most_bytes: MOST_AUDIO_BYTES,
    }
}

fn now_seconds() -> Option<u64> {
    let elapsed = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
    Some(elapsed.as_secs())
}

#[cfg(test)]
mod testing;
#[cfg(test)]
mod tests;
