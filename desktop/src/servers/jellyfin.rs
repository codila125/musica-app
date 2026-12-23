//! A Jellyfin server.

mod parse;

use std::fmt;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::connection::{ConnectError, Credentials};
use super::lyrics::{ServerLine, join_lines};
use super::request::{self, Failure, address, text};
use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, PlaylistSummary, SortDirection,
    SourceError, SourceKind, Track, TrackPage, TrackSort,
};
use crate::platform::network::{Method, Request};
use crate::platform::random;

const DEVICE_NAME: &str = if cfg!(target_os = "macos") {
    "Musica for macOS"
} else {
    "Musica for Linux"
};
const COLLECTION_PAGE_SIZE: usize = 50;
/// Their ids go into an address, which servers only read up to some 8,000 characters.
const ALBUMS_AT_ONCE: usize = 100;
/// These lists are put in order here, so they must come with the date a song was added.
const WITH_DATES: (&str, &str) = ("fields", "DateCreated");
/// Jellyfin counts time in 100-nanosecond ticks.
const TICKS_PER_MS: f64 = 10_000.0;

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JellyfinConnection {
    pub server_url: String,
    pub user_id: String,
    pub token: String,
    pub device_id: String,
}

impl fmt::Debug for JellyfinConnection {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("JellyfinConnection")
            .finish_non_exhaustive()
    }
}

/// One request to make of the server.
struct Call<'a> {
    method: Method,
    path: &'a [&'a str],
    query: &'a [(&'a str, &'a str)],
    body: Option<&'a Value>,
}

impl<'a> Call<'a> {
    const fn get(path: &'a [&'a str], query: &'a [(&'a str, &'a str)]) -> Self {
        Self {
            method: Method::Get,
            path,
            query,
            body: None,
        }
    }
}

fn authorization(device_id: &str, token: Option<&str>) -> String {
    let version = env!("CARGO_PKG_VERSION");
    let token = token.map_or_else(String::new, |token| format!(", Token=\"{token}\""));
    format!(
        "MediaBrowser Client=\"Musica\", Device=\"{DEVICE_NAME}\", DeviceId=\"{device_id}\", \
         Version=\"{version}\"{token}"
    )
}

fn send(server_url: &str, call: &Call<'_>, authorization: &str) -> Result<Value, Failure> {
    let url = address(server_url, call.path, call.query)?;
    let body = call.body.map(Value::to_string).unwrap_or_default();
    let mut headers = vec![("Authorization", authorization)];
    if call.body.is_some() {
        headers.push(("Content-Type", "application/json"));
    }
    request::exchange_json(Request {
        method: call.method,
        url: &url,
        headers: &headers,
        body: body.as_bytes(),
        timeout: request::REQUEST_TIMEOUT,
        max_bytes: 0,
    })
}

/// A version 4 UUID, so that the server can tell this installation from others.
fn new_device_id() -> std::io::Result<String> {
    let mut bytes = random::bytes::<16>()?;
    bytes[6] = bytes[6] & 0x0f | 0x40;
    bytes[8] = bytes[8] & 0x3f | 0x80;
    let hex = format!("{:032x}", u128::from_be_bytes(bytes));
    let groups = [0..8, 8..12, 12..16, 16..20, 20..32];
    let parts: Vec<&str> = groups.into_iter().filter_map(|g| hex.get(g)).collect();
    Ok(format!("Musica-{}", parts.join("-")))
}

pub fn log_in(credentials: &Credentials) -> Result<JellyfinConnection, ConnectError> {
    let device_id = new_device_id().map_err(|error| {
        log::error!("no randomness for a device id: {error}");
        ConnectError::CouldNotConnect
    })?;
    let body = json!({ "Username": credentials.username, "Pw": credentials.password });
    let call = Call {
        method: Method::Post,
        path: &["Users", "AuthenticateByName"],
        query: &[],
        body: Some(&body),
    };
    let reply = send(
        &credentials.server_url,
        &call,
        &authorization(&device_id, None),
    )
    .map_err(|failure| match failure {
        // 401 is the only status that means bad credentials; a wrong path or a server fault
        // must not masquerade as it.
        Failure::Status(401) => ConnectError::InvalidCredentials,
        Failure::Status(status) => ConnectError::ServerStatus(status),
        other => ConnectError::of_session(&other),
    })?;
    if !reply.is_object() {
        return Err(ConnectError::UnexpectedResponse);
    }
    let user_id = reply.get("User").and_then(|user| text(user, "Id"));
    match (text(&reply, "AccessToken"), user_id) {
        (Some(token), Some(user_id)) => Ok(JellyfinConnection {
            server_url: credentials.server_url.clone(),
            user_id: user_id.to_owned(),
            token: token.to_owned(),
            device_id,
        }),
        _ => Err(ConnectError::InvalidCredentials),
    }
}

/// An instant as `2026-01-31T13:05:09.000Z`.
fn iso_instant(unix_ms: u64) -> String {
    let (seconds, milliseconds) = (unix_ms / 1000, unix_ms % 1000);
    let (days, rest) = (seconds / 86_400, seconds % 86_400);
    // Howard Hinnant's civil-from-days, counting from 1 March of year 0.
    let days = days + 719_468;
    let (era, day_of_era) = (days / 146_097, days % 146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted_month = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * shifted_month + 2) / 5 + 1;
    let month = if shifted_month < 10 {
        shifted_month + 3
    } else {
        shifted_month - 9
    };
    let year = era * 400 + year_of_era + u64::from(month <= 2);
    let (hour, minute, second) = (rest / 3600, rest / 60 % 60, rest % 60);
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{milliseconds:03}Z")
}

const fn sort_name(sort: TrackSort) -> &'static str {
    match sort {
        TrackSort::Date => "DateCreated",
        TrackSort::Length => "Runtime",
        TrackSort::Alphabetical => "SortName",
    }
}

const fn sort_order(direction: SortDirection) -> &'static str {
    match direction {
        SortDirection::Ascending => "Ascending",
        SortDirection::Descending => "Descending",
    }
}

#[derive(Debug)]
pub struct Jellyfin {
    connection: JellyfinConnection,
}

impl Jellyfin {
    pub const fn new(connection: JellyfinConnection) -> Self {
        Self { connection }
    }

    fn call(&self, call: &Call<'_>) -> Result<Value, Failure> {
        let connection = &self.connection;
        let header = authorization(&connection.device_id, Some(&connection.token));
        send(&connection.server_url, call, &header)
    }

    /// A listing of the signed-in user's library.
    fn items(&self, path: &[&str], query: &[(&str, &str)]) -> Result<Value, Failure> {
        let mut all = vec![("userId", self.connection.user_id.as_str())];
        all.extend_from_slice(query);
        self.call(&Call::get(path, &all))
    }

    pub fn track_count(&self) -> Result<usize, ConnectError> {
        let query = [
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("Limit", "0"),
        ];
        let reply = self
            .items(&["Items"], &query)
            .map_err(|failure| ConnectError::of_session(&failure))?;
        if !reply.is_object() {
            return Err(ConnectError::UnexpectedResponse);
        }
        let count = reply.get("TotalRecordCount").and_then(Value::as_u64);
        count
            .and_then(|count| usize::try_from(count).ok())
            .ok_or(ConnectError::TrackCountUnavailable)
    }

    /// One page of `item_type`, searched and ordered as `page` and `sort_by` say.
    fn page(
        &self,
        path: &[&str],
        page: &TrackPage,
        extra: &[(&str, &str)],
    ) -> Result<Value, Failure> {
        let (offset, limit) = (page.offset.to_string(), page.limit.to_string());
        let mut query = vec![("StartIndex", offset.as_str()), ("Limit", limit.as_str())];
        query.extend_from_slice(extra);
        let search = page.query.trim();
        if !search.is_empty() {
            query.push(("SearchTerm", search));
        }
        self.items(path, &query)
    }

    /// Every page of a listing, one after another.
    fn all_pages(&self, path: &[&str], query: &[(&str, &str)]) -> Result<Vec<Value>, SourceError> {
        let limit = COLLECTION_PAGE_SIZE.to_string();
        let mut all = Vec::new();
        loop {
            let start = all.len().to_string();
            let mut paged = query.to_vec();
            paged.extend([("startIndex", start.as_str()), ("limit", limit.as_str())]);
            let records = parse::records(self.items(path, &paged)?)?;
            // A server or cache that ignores where to start sends the same page for ever.
            let is_repeated = !records.is_empty() && all.ends_with(&records);
            let is_last = records.len() < COLLECTION_PAGE_SIZE;
            if !is_repeated {
                all.extend(records);
            }
            if is_last || is_repeated {
                return Ok(all);
            }
        }
    }

    fn favorites(&self) -> Result<Vec<Value>, SourceError> {
        let query = [
            ("includeItemTypes", "Audio"),
            ("isFavorite", "true"),
            ("recursive", "true"),
            WITH_DATES,
        ];
        self.all_pages(&["Items"], &query)
    }

    fn tracks_of(&self, records: &[Value]) -> Vec<Track> {
        records
            .iter()
            .filter_map(|item| parse::track(item, &self.connection))
            .collect()
    }

    fn change(
        &self,
        method: Method,
        path: &[&str],
        query: &[(&str, &str)],
    ) -> Result<(), SourceError> {
        self.call(&Call {
            method,
            path,
            query,
            body: None,
        })?;
        Ok(())
    }
}

impl MusicSource for Jellyfin {
    fn kind(&self) -> SourceKind {
        SourceKind::Jellyfin
    }

    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError> {
        let query = [
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SortBy", sort_name(page.sort.sort)),
            ("SortOrder", sort_order(page.sort.direction)),
        ];
        let reply = self.page(&["Items"], page, &query)?;
        Ok(self.tracks_of(&parse::records(reply)?))
    }

    fn track(&self, id: &str) -> Result<Option<Track>, SourceError> {
        let records = parse::records(self.items(&["Items"], &[("Ids", id)])?)?;
        Ok(self.tracks_of(&records).into_iter().next())
    }

    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError> {
        let limit = count.to_string();
        let query = [
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SortBy", "Random"),
            ("Limit", &limit),
        ];
        let reply = self.items(&["Items"], &query)?;
        Ok(self.tracks_of(&parse::records(reply)?))
    }

    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        let query = [
            ("IncludeItemTypes", "MusicAlbum"),
            ("Recursive", "true"),
            ("SortBy", "SortName"),
            ("SortOrder", "Ascending"),
        ];
        let records = parse::records(self.page(&["Items"], page, &query)?)?;
        Ok(parse::albums(&records, &self.connection))
    }

    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        let query = [("SortBy", "SortName"), ("SortOrder", "Ascending")];
        let reply = self.page(&["Artists", "AlbumArtists"], page, &query)?;
        Ok(parse::artists(&parse::records(reply)?, &self.connection))
    }

    fn album_tracks(&self, album_id: &str) -> Result<Vec<Track>, SourceError> {
        let query = [
            ("ParentId", album_id),
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SortBy", "ParentIndexNumber,IndexNumber,SortName"),
        ];
        let reply = self.items(&["Items"], &query)?;
        Ok(self.tracks_of(&parse::records(reply)?))
    }

    /// Albums are found through the tracks, because an album without a matching album artist
    /// tag is not linked to the artist.
    fn artist_detail(&self, artist_id: &str) -> Result<ArtistDetail, SourceError> {
        let query = [
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("ArtistIds", artist_id),
            ("SortBy", "SortName"),
        ];
        let records = parse::records(self.items(&["Items"], &query)?)?;
        let tracks = self.tracks_of(&records);
        let album_ids = parse::album_ids(&records);
        let mut albums = Vec::new();
        for ids in album_ids.chunks(ALBUMS_AT_ONCE) {
            let ids = ids.join(",");
            let query = [("Ids", ids.as_str()), ("SortBy", "ProductionYear,SortName")];
            let records = parse::records(self.items(&["Items"], &query)?)?;
            albums.extend(parse::albums(&records, &self.connection));
        }
        if album_ids.len() > ALBUMS_AT_ONCE {
            albums.sort_by_cached_key(|album| (album.year, album.name.to_lowercase()));
        }
        Ok(ArtistDetail { albums, tracks })
    }

    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        let query = [("includeItemTypes", "Playlist"), ("recursive", "true")];
        let records = self.all_pages(&["Items"], &query)?;
        Ok(records.iter().filter_map(parse::playlist).collect())
    }

    fn playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, SourceError> {
        let records = self.all_pages(&["Playlists", playlist_id, "Items"], &[WITH_DATES])?;
        Ok(self.tracks_of(&records))
    }

    fn create_playlist(&self, name: &str) -> Result<String, SourceError> {
        let body = json!({ "Name": name, "UserId": self.connection.user_id, "MediaType": "Audio" });
        let reply = self.call(&Call {
            method: Method::Post,
            path: &["Playlists"],
            query: &[],
            body: Some(&body),
        })?;
        let id = text(&reply, "Id").ok_or(SourceError::UnexpectedResponse)?;
        Ok(id.to_owned())
    }

    fn delete_playlist(&self, playlist_id: &str) -> Result<(), SourceError> {
        self.change(Method::Delete, &["Items", playlist_id], &[])
    }

    fn add_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), SourceError> {
        let query = [("ids", track_id), ("userId", &self.connection.user_id)];
        self.change(Method::Post, &["Playlists", playlist_id, "Items"], &query)
    }

    fn remove_from_playlist(&self, playlist_id: &str, track: &Track) -> Result<(), SourceError> {
        let entry = track.playlist_entry_id.as_deref();
        let query = [("entryIds", entry.ok_or(SourceError::Unsupported)?)];
        self.change(Method::Delete, &["Playlists", playlist_id, "Items"], &query)
    }

    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        let records = self.favorites()?;
        let named = records.iter().filter(|item| text(item, "Name").is_some());
        Ok(named
            .filter_map(|item| text(item, "Id").map(str::to_owned))
            .collect())
    }

    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        Ok(self.tracks_of(&self.favorites()?))
    }

    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError> {
        let method = if is_favorite {
            Method::Post
        } else {
            Method::Delete
        };
        let query = [("userId", self.connection.user_id.as_str())];
        self.change(method, &["UserFavoriteItems", track_id], &query)
    }

    fn lyrics(&self, track: &Track) -> Result<Option<String>, SourceError> {
        let Some(url) = &track.lyrics_uri else {
            return Ok(None);
        };
        let reply = request::exchange_json(Request {
            method: Method::Get,
            url,
            headers: &[],
            body: &[],
            timeout: super::lyrics::TIMEOUT,
            max_bytes: 0,
        });
        match reply {
            Ok(payload) => {
                let lines = payload.get("Lyrics").and_then(Value::as_array);
                Ok(lines.and_then(|lines| join_lines(&lines.iter().map(line).collect::<Vec<_>>())))
            }
            Err(Failure::Status(404)) => Ok(None),
            Err(failure) => Err(failure.into()),
        }
    }

    /// Updates the track's play count and last-played date.
    fn report_play(&self, track_id: &str, played_at_ms: u64) -> Result<(), SourceError> {
        let played = iso_instant(played_at_ms);
        let query = [
            ("userId", self.connection.user_id.as_str()),
            ("datePlayed", &played),
        ];
        self.change(Method::Post, &["UserPlayedItems", track_id], &query)
    }
}

fn line(line: &Value) -> ServerLine<'_> {
    let start = line.get("Start").and_then(Value::as_f64);
    ServerLine {
        start_ms: start.map(|ticks| ticks / TICKS_PER_MS),
        text: text(line, "Text").unwrap_or_default(),
    }
}

#[cfg(test)]
mod tests;
