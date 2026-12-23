//! The local library as a place music comes from.

use std::collections::HashMap;
use std::hash::{BuildHasher as _, RandomState};
use std::io;

use super::LocalLibrary;
use super::index::Song;
use super::query;
use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, PlaylistSummary, SortSelection,
    SourceError, SourceKind, Track, TrackPage,
};
use crate::platform::paths::file_path;
use crate::platform::tags::read_lyrics;

fn page_of<T>(items: impl IntoIterator<Item = T>, page: &TrackPage) -> Vec<T> {
    items
        .into_iter()
        .skip(page.offset)
        .take(page.limit)
        .collect()
}

/// Local files have no server; the closest word for a file that fails is an unreadable answer.
fn disk_error(error: &io::Error) -> SourceError {
    log::warn!("the liked songs file could not be used: {error}");
    SourceError::UnexpectedResponse
}

fn query_of(page: &TrackPage) -> String {
    page.query.trim().to_lowercase()
}

impl LocalLibrary {
    /// The songs that count as music and pass `keep`.
    fn music(songs: &[Song], keep: impl Fn(&Song) -> bool) -> Vec<&Song> {
        songs
            .iter()
            .filter(|song| query::is_music(song) && keep(song))
            .collect()
    }

    pub(super) fn to_tracks(&self, songs: &[&Song]) -> Vec<Track> {
        songs
            .iter()
            .map(|song| query::to_track(song, &self.covers_folder))
            .collect()
    }
}

impl MusicSource for LocalLibrary {
    fn kind(&self) -> SourceKind {
        SourceKind::Local
    }

    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError> {
        let songs = self.songs();
        let text = query_of(page);
        let mut found = Self::music(&songs, |song| query::matches(song, &text));
        query::sort_songs(&mut found, page.sort);
        Ok(self.to_tracks(&page_of(found, page)))
    }

    fn track(&self, id: &str) -> Result<Option<Track>, SourceError> {
        let songs = self.songs();
        let found = songs.iter().find(|song| song.id == id);
        Ok(found.map(|song| query::to_track(song, &self.covers_folder)))
    }

    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError> {
        let songs = self.songs();
        let mut found = Self::music(&songs, |_| true);
        let random = RandomState::new();
        found.sort_by_cached_key(|song| random.hash_one(&song.id));
        found.truncate(count);
        Ok(self.to_tracks(&found))
    }

    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        let songs = self.songs();
        let found = Self::music(&songs, |_| true);
        let wanted = (query_of(page), page.sort);
        let albums = query::albums(&found, &self.covers_folder, (&wanted.0, wanted.1));
        Ok(page_of(albums, page))
    }

    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        let songs = self.songs();
        let found = Self::music(&songs, |_| true);
        let text = query_of(page);
        let artists = query::artists(&found, &self.covers_folder, (&text, page.sort));
        Ok(page_of(artists, page))
    }

    fn album_tracks(&self, album_id: &str) -> Result<Vec<Track>, SourceError> {
        let songs = self.songs();
        let mut found = Self::music(&songs, |song| {
            query::album_id(song).as_deref() == Some(album_id)
        });
        query::sort_as_album(&mut found);
        Ok(self.to_tracks(&found))
    }

    fn artist_detail(&self, artist_id: &str) -> Result<ArtistDetail, SourceError> {
        let songs = self.songs();
        let mut found = Self::music(&songs, |song| {
            song.artist
                .as_deref()
                .is_some_and(|name| query::artist_id(name) == artist_id)
        });
        let albums = query::albums(&found, &self.covers_folder, ("", SortSelection::default()));
        query::sort_songs(&mut found, SortSelection::default());
        Ok(ArtistDetail {
            albums,
            tracks: self.to_tracks(&found),
        })
    }

    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        Err(SourceError::Unsupported)
    }

    fn playlist_tracks(&self, _playlist_id: &str) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }

    fn create_playlist(&self, _name: &str) -> Result<String, SourceError> {
        Err(SourceError::Unsupported)
    }

    fn delete_playlist(&self, _playlist_id: &str) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }

    fn add_to_playlist(&self, _playlist_id: &str, _track_id: &str) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }

    fn remove_from_playlist(&self, _playlist_id: &str, _track: &Track) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }

    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        self.favorites.ids().map_err(|error| disk_error(&error))
    }

    /// In the order they were liked; a song that is gone is left out.
    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        let songs = self.songs();
        let by_id: HashMap<&str, &Song> = Self::music(&songs, |_| true)
            .into_iter()
            .map(|song| (song.id.as_str(), song))
            .collect();
        let found: Vec<&Song> = self
            .favorite_ids()?
            .iter()
            .filter_map(|id| by_id.get(id.as_str()).copied())
            .collect();
        Ok(self.to_tracks(&found))
    }

    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError> {
        self.favorites
            .set(track_id, is_favorite)
            .map_err(|error| disk_error(&error))
    }

    fn lyrics(&self, track: &Track) -> Result<Option<String>, SourceError> {
        let Some(path) = file_path(&track.uri) else {
            return Ok(None);
        };
        read_lyrics(&path).map_err(|error| {
            log::warn!("the lyrics of a file could not be read: {error}");
            SourceError::UnexpectedResponse
        })
    }

    /// There is nobody to tell about local plays.
    fn report_play(&self, _track_id: &str, _played_at_ms: u64) -> Result<(), SourceError> {
        Ok(())
    }
}
