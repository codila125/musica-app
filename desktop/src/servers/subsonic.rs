//! A Subsonic server, such as Navidrome.

mod lyrics;
mod parse;

use std::cmp::Reverse;
use std::fmt;
use std::sync::{Mutex, PoisonError};
use std::thread;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::connection::{ConnectError, Credentials};
use super::request::{self, Failure, address, text};
use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, PlaylistSummary, SourceError,
    SourceKind, Track, TrackPage,
};
use crate::platform::network::{Method, Request};
use crate::platform::random;

const API_VERSION: &str = "1.16.1";
/// As many albums as are read at once for an artist's page.
const PARALLEL_ALBUMS: usize = 5;

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SubsonicConnection {
    pub server_url: String,
    pub username: String,
    pub salt: String,
    pub token: String,
}

impl fmt::Debug for SubsonicConnection {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SubsonicConnection")
            .finish_non_exhaustive()
    }
}

/// The token is `md5(password + salt)`, so the password itself is never sent or kept.
pub fn log_in(credentials: &Credentials) -> Result<SubsonicConnection, ConnectError> {
    let salt = random::bytes::<8>().map_err(|error| {
        log::error!("no randomness for a login salt: {error}");
        ConnectError::CouldNotConnect
    })?;
    let salt = format!("{:016x}", u64::from_be_bytes(salt));
    let token = format!(
        "{:x}",
        md5::compute(format!("{}{salt}", credentials.password))
    );
    let connection = SubsonicConnection {
        server_url: credentials.server_url.clone(),
        username: credentials.username.clone(),
        salt,
        token,
    };
    Subsonic::new(connection.clone())
        .ping()
        .map_err(|failure| match failure {
            Failure::Status(_) => ConnectError::LoginFailed,
            Failure::Refused { message, .. } => {
                ConnectError::Refused(message.unwrap_or_else(|| "Login failed.".to_owned()))
            }
            other => ConnectError::of_session(&other),
        })?;
    Ok(connection)
}

/// The body of a reply that the server did not mark as failed.
fn read_response(mut payload: Value) -> Result<Value, Failure> {
    let body = payload
        .get_mut("subsonic-response")
        .map(Value::take)
        .filter(Value::is_object)
        .ok_or(Failure::Unreadable)?;
    if text(&body, "status") != Some("failed") {
        return Ok(body);
    }
    let error = body.get("error");
    Err(Failure::Refused {
        code: error.and_then(|e| e.get("code")).and_then(Value::as_i64),
        message: error.and_then(|e| text(e, "message")).map(str::to_owned),
    })
}

#[derive(Debug)]
pub struct Subsonic {
    connection: SubsonicConnection,
    /// Held while a song is found in a playlist and removed by its position.
    removing: Mutex<()>,
}

impl Subsonic {
    pub const fn new(connection: SubsonicConnection) -> Self {
        Self {
            connection,
            removing: Mutex::new(()),
        }
    }

    /// An address for `method`, carrying the login.
    fn url(&self, method: &str, query: &[(&str, &str)]) -> Result<String, Failure> {
        let connection = &self.connection;
        let mut all = vec![
            ("u", connection.username.as_str()),
            ("t", &connection.token),
            ("s", &connection.salt),
            ("v", API_VERSION),
            ("c", "Musica"),
            ("f", "json"),
        ];
        all.extend_from_slice(query);
        let endpoint = format!("{method}.view");
        address(&connection.server_url, &["rest", &endpoint], &all)
    }

    fn call(&self, method: &str, query: &[(&str, &str)]) -> Result<Value, Failure> {
        let url = self.url(method, query)?;
        read_response(request::exchange_json(Request {
            method: Method::Get,
            url: &url,
            headers: &[],
            body: &[],
            timeout: request::REQUEST_TIMEOUT,
            max_bytes: 0,
        })?)
    }

    fn ping(&self) -> Result<(), Failure> {
        let body = self.call("ping", &[])?;
        match text(&body, "status") {
            Some("ok") => Ok(()),
            _ => Err(Failure::Unreadable),
        }
    }

    pub fn track_count(&self) -> Result<usize, ConnectError> {
        let body = self
            .call("getScanStatus", &[])
            .map_err(|failure| ConnectError::of_session(&failure))?;
        let count = body
            .get("scanStatus")
            .and_then(|status| status.get("count"));
        count
            .and_then(Value::as_u64)
            .and_then(|count| usize::try_from(count).ok())
            .ok_or(ConnectError::TrackCountUnavailable)
    }

    /// `search3` with an empty query lists everything, so one call both browses and searches.
    fn search(&self, kind: &str, page: &TrackPage) -> Result<Value, SourceError> {
        let (offset, limit) = (page.offset.to_string(), page.limit.to_string());
        let count = |of: &str| if of == kind { limit.as_str() } else { "0" };
        let offset_name = format!("{kind}Offset");
        let query = [
            ("query", page.query.trim()),
            ("songCount", count("song")),
            ("albumCount", count("album")),
            ("artistCount", count("artist")),
            (&offset_name, &offset),
        ];
        Ok(self.call("search3", &query)?)
    }

    /// The songs under `section.list` of a method's reply; a missing section is an error.
    fn songs_in(
        &self,
        (method, id): (&str, &str),
        (section, list): (&str, &str),
    ) -> Result<Vec<Track>, SourceError> {
        let query: &[(&str, &str)] = if id.is_empty() { &[] } else { &[("id", id)] };
        let body = self.call(method, query)?;
        let found = body.get(section).ok_or(SourceError::UnexpectedResponse)?;
        self.tracks_of(found.get(list))
    }

    fn tracks_of(&self, songs: Option<&Value>) -> Result<Vec<Track>, SourceError> {
        let records = parse::records(songs)?;
        Ok(records
            .into_iter()
            .filter_map(|song| parse::track(song, self))
            .collect())
    }

    fn change(&self, method: &str, query: &[(&str, &str)]) -> Result<(), SourceError> {
        self.call(method, query)?;
        Ok(())
    }

    /// The songs of each album, all asked for at once.
    fn songs_at_once(&self, albums: &[AlbumSummary]) -> Result<Vec<Track>, SourceError> {
        thread::scope(|scope| {
            // Every worker starts before the first is waited for.
            let mut workers = Vec::with_capacity(albums.len());
            for album in albums {
                workers.push(scope.spawn(|| self.album_tracks(&album.id)));
            }
            let mut tracks = Vec::new();
            for worker in workers {
                let answer = worker.join();
                tracks.extend(answer.unwrap_or(Err(SourceError::UnexpectedResponse))?);
            }
            Ok(tracks)
        })
    }

    /// The songs of every album, a few albums at a time.
    fn songs_of(&self, albums: &[AlbumSummary]) -> Result<Vec<Track>, SourceError> {
        let mut tracks = Vec::new();
        for batch in albums.chunks(PARALLEL_ALBUMS) {
            tracks.extend(self.songs_at_once(batch)?);
        }
        Ok(tracks)
    }

    /// Older servers answer `createPlaylist` with nothing, so the new one is looked up.
    fn newest_playlist_named(&self, name: &str) -> Result<String, SourceError> {
        let mut playlists = self.playlists()?.into_iter().rev();
        let found = playlists.find(|playlist| playlist.name == name);
        found
            .map(|playlist| playlist.id)
            .ok_or(SourceError::UnexpectedResponse)
    }
}

/// Where the song that was listed at `listed` is now: its nearest place, if it is there twice.
fn position_now<'a>(entries: &'a [Track], (id, listed): (&str, &str)) -> Option<&'a str> {
    let place = |position: &str| position.parse::<usize>().unwrap_or_default();
    entries
        .iter()
        .filter(|entry| entry.id == id)
        .filter_map(|entry| entry.playlist_entry_id.as_deref())
        .min_by_key(|position| place(position).abs_diff(place(listed)))
}

impl MusicSource for Subsonic {
    fn kind(&self) -> SourceKind {
        SourceKind::Subsonic
    }

    /// `search3` cannot sort, so `page.sort` is left to the server, as on the phone.
    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError> {
        let body = self.search("song", page)?;
        self.tracks_of(body.get("searchResult3").and_then(|r| r.get("song")))
    }

    fn track(&self, id: &str) -> Result<Option<Track>, SourceError> {
        let body = self.call("getSong", &[("id", id)])?;
        let song = body.get("song");
        Ok(song.and_then(|song| parse::track(song, self)))
    }

    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError> {
        let body = self.call("getRandomSongs", &[("size", &count.to_string())])?;
        self.tracks_of(body.get("randomSongs").and_then(|r| r.get("song")))
    }

    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        let body = self.search("album", page)?;
        let result = body
            .get("searchResult3")
            .ok_or(SourceError::UnexpectedResponse)?;
        parse::albums(result.get("album"), self)
    }

    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        let body = self.search("artist", page)?;
        let result = body
            .get("searchResult3")
            .ok_or(SourceError::UnexpectedResponse)?;
        parse::artists(result.get("artist"), self)
    }

    fn album_tracks(&self, album_id: &str) -> Result<Vec<Track>, SourceError> {
        self.songs_in(("getAlbum", album_id), ("album", "song"))
    }

    fn artist_detail(&self, artist_id: &str) -> Result<ArtistDetail, SourceError> {
        let body = self.call("getArtist", &[("id", artist_id)])?;
        let artist = body.get("artist").ok_or(SourceError::UnexpectedResponse)?;
        let albums = parse::albums(artist.get("album"), self)?;
        let mut tracks = self.songs_of(&albums)?;
        tracks
            .sort_by_cached_key(|track| (track.title.to_lowercase(), Reverse(track.title.clone())));
        Ok(ArtistDetail { albums, tracks })
    }

    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        let body = self.call("getPlaylists", &[])?;
        parse::playlists(body.get("playlists").and_then(|p| p.get("playlist")))
    }

    fn playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, SourceError> {
        let body = self.call("getPlaylist", &[("id", playlist_id)])?;
        let playlist = body
            .get("playlist")
            .ok_or(SourceError::UnexpectedResponse)?;
        parse::playlist_entries(playlist.get("entry"), self)
    }

    fn create_playlist(&self, name: &str) -> Result<String, SourceError> {
        let body = self.call("createPlaylist", &[("name", name)])?;
        match body.get("playlist").and_then(|p| text(p, "id")) {
            Some(id) => Ok(id.to_owned()),
            None => self.newest_playlist_named(name),
        }
    }

    fn delete_playlist(&self, playlist_id: &str) -> Result<(), SourceError> {
        self.change("deletePlaylist", &[("id", playlist_id)])
    }

    fn add_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), SourceError> {
        let query = [("playlistId", playlist_id), ("songIdToAdd", track_id)];
        self.change("updatePlaylist", &query)
    }

    fn remove_from_playlist(&self, playlist_id: &str, track: &Track) -> Result<(), SourceError> {
        let listed = track.playlist_entry_id.as_deref();
        let listed = listed.ok_or(SourceError::Unsupported)?;
        let _guard = self.removing.lock().unwrap_or_else(PoisonError::into_inner);
        // The server only takes a position, and the page's may be from before another change.
        let entries = self.playlist_tracks(playlist_id)?;
        let Some(index) = position_now(&entries, (&track.id, listed)) else {
            return Ok(());
        };
        let query = [("playlistId", playlist_id), ("songIndexToRemove", index)];
        self.change("updatePlaylist", &query)
    }

    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        let tracks = self.favorite_tracks()?;
        Ok(tracks.into_iter().map(|track| track.id).collect())
    }

    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        self.songs_in(("getStarred2", ""), ("starred2", "song"))
    }

    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError> {
        let method = if is_favorite { "star" } else { "unstar" };
        self.change(method, &[("id", track_id)])
    }

    fn lyrics(&self, track: &Track) -> Result<Option<String>, SourceError> {
        match &track.lyrics_uri {
            Some(uri) => lyrics::fetch(uri, super::lyrics::TIMEOUT),
            None => Ok(None),
        }
    }

    /// Scrobbles, which updates the play count and tells Last.fm when the server is set up to.
    fn report_play(&self, track_id: &str, played_at_ms: u64) -> Result<(), SourceError> {
        let time = played_at_ms.to_string();
        let query = [("id", track_id), ("time", &time), ("submission", "true")];
        self.change("scrobble", &query)
    }
}

#[cfg(test)]
mod tests;
