//! Keeps playlists and favorites for a little while, so that going back to a page is instant.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, PlaylistSummary, SourceError,
    SourceKind, Track, TrackPage,
};

const TIME_TO_LIVE: Duration = Duration::from_secs(30);
const MAX_CACHED_RESPONSES: usize = 32;

/// An answer and when it was saved; empty while it is first being loaded.
type Entry<V> = Arc<Mutex<Option<(Instant, V)>>>;

struct Slot<V> {
    created: Instant,
    value: Entry<V>,
}

/// One kind of answer, by what was asked.
struct Store<V>(Mutex<HashMap<String, Slot<V>>>);

impl<V> fmt::Debug for Store<V> {
    /// Leaves the answers out: tracks carry addresses with a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Store")
    }
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl<V: Clone> Store<V> {
    fn new() -> Self {
        Self(Mutex::new(HashMap::new()))
    }

    /// Callers asking the same thing wait for one load. Failures are not kept.
    fn read(
        &self,
        key: &str,
        load: impl FnOnce() -> Result<V, SourceError>,
    ) -> Result<V, SourceError> {
        let slot = self.slot(key);
        let mut entry = locked(&slot);
        if let Some((saved, value)) = entry.as_ref()
            && saved.elapsed() < TIME_TO_LIVE
        {
            return Ok(value.clone());
        }
        let value = load()?;
        *entry = Some((Instant::now(), value.clone()));
        Ok(value)
    }

    fn slot(&self, key: &str) -> Entry<V> {
        let mut slots = locked(&self.0);
        if !slots.contains_key(key) && slots.len() >= MAX_CACHED_RESPONSES {
            let oldest = slots.iter().min_by_key(|(_, slot)| slot.created);
            if let Some(oldest) = oldest.map(|(key, _)| key.clone()) {
                slots.remove(&oldest);
            }
        }
        let slot = slots.entry(key.to_owned()).or_insert_with(|| Slot {
            created: Instant::now(),
            value: Arc::default(),
        });
        Arc::clone(&slot.value)
    }

    /// A load still under way writes into its old slot, which nothing reads again.
    fn clear(&self) {
        locked(&self.0).clear();
    }
}

/// A source whose collections are remembered until something changes them.
#[derive(Debug)]
pub struct Cached<S> {
    inner: S,
    playlists: Store<Vec<PlaylistSummary>>,
    tracks: Store<Vec<Track>>,
    ids: Store<Vec<String>>,
}

impl<S: MusicSource> Cached<S> {
    pub fn new(inner: S) -> Self {
        Self {
            inner,
            playlists: Store::new(),
            tracks: Store::new(),
            ids: Store::new(),
        }
    }

    fn after_change<T>(&self, result: Result<T, SourceError>) -> Result<T, SourceError> {
        if result.is_ok() {
            self.playlists.clear();
            self.tracks.clear();
            self.ids.clear();
        }
        result
    }
}

impl<S: MusicSource> MusicSource for Cached<S> {
    fn kind(&self) -> SourceKind {
        self.inner.kind()
    }

    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError> {
        self.inner.tracks(page)
    }

    fn track(&self, id: &str) -> Result<Option<Track>, SourceError> {
        self.inner.track(id)
    }

    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError> {
        self.inner.random_tracks(count)
    }

    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        self.inner.albums(page)
    }

    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        self.inner.artists(page)
    }

    fn album_tracks(&self, album_id: &str) -> Result<Vec<Track>, SourceError> {
        self.inner.album_tracks(album_id)
    }

    fn artist_detail(&self, artist_id: &str) -> Result<ArtistDetail, SourceError> {
        self.inner.artist_detail(artist_id)
    }

    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        self.playlists.read("playlists", || self.inner.playlists())
    }

    fn playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, SourceError> {
        let key = format!("playlist-tracks:{playlist_id}");
        self.tracks
            .read(&key, || self.inner.playlist_tracks(playlist_id))
    }

    fn create_playlist(&self, name: &str) -> Result<String, SourceError> {
        self.after_change(self.inner.create_playlist(name))
    }

    fn delete_playlist(&self, playlist_id: &str) -> Result<(), SourceError> {
        self.after_change(self.inner.delete_playlist(playlist_id))
    }

    fn add_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), SourceError> {
        self.after_change(self.inner.add_to_playlist(playlist_id, track_id))
    }

    fn remove_from_playlist(&self, playlist_id: &str, track: &Track) -> Result<(), SourceError> {
        self.after_change(self.inner.remove_from_playlist(playlist_id, track))
    }

    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        self.ids.read("favorite-ids", || self.inner.favorite_ids())
    }

    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        self.tracks
            .read("favorite-tracks", || self.inner.favorite_tracks())
    }

    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError> {
        self.after_change(self.inner.set_favorite(track_id, is_favorite))
    }

    fn lyrics(&self, track: &Track) -> Result<Option<String>, SourceError> {
        self.inner.lyrics(track)
    }

    fn report_play(&self, track_id: &str, played_at_ms: u64) -> Result<(), SourceError> {
        self.inner.report_play(track_id, played_at_ms)
    }
}

#[cfg(test)]
mod tests;
