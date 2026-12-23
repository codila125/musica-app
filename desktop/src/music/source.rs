//! What every place music comes from can do.

use std::fmt;

use serde::{Deserialize, Serialize};

use super::{AlbumSummary, ArtistDetail, ArtistSummary, PlaylistSummary, SortSelection, Track};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SourceKind {
    Local,
    Jellyfin,
    Subsonic,
}

/// Why a source could not answer. Never carries an address: those can hold a login.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SourceError {
    /// The server did not answer.
    Unreachable,
    /// The login is wrong or no longer accepted.
    Unauthorized,
    /// The server answered with something we cannot read.
    UnexpectedResponse,
    /// The source has no such feature, such as playlists for local files.
    Unsupported,
}

impl fmt::Display for SourceError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Unreachable => "the server did not answer",
            Self::Unauthorized => "the server did not accept the login",
            Self::UnexpectedResponse => "the server sent an answer Musica cannot read",
            Self::Unsupported => "this source cannot do that",
        })
    }
}

impl std::error::Error for SourceError {}

/// A slice of a listing, for paging while scrolling.
#[derive(Clone, Debug, Default, PartialEq, Eq, Hash)]
pub struct TrackPage {
    pub offset: usize,
    pub limit: usize,
    /// Empty for everything.
    pub query: String,
    pub sort: SortSelection,
}

/// A place music comes from. Every call blocks, so call it from [`crate::executor::Executor`].
/// Listings return an empty page at the end.
pub trait MusicSource: fmt::Debug + Send + Sync {
    fn kind(&self) -> SourceKind;
    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError>;
    /// One song of the library, or `None` when it is gone.
    fn track(&self, id: &str) -> Result<Option<Track>, SourceError>;
    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError>;
    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError>;
    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError>;
    fn album_tracks(&self, album_id: &str) -> Result<Vec<Track>, SourceError>;
    fn artist_detail(&self, artist_id: &str) -> Result<ArtistDetail, SourceError>;
    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError>;
    fn playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, SourceError>;
    /// Returns the new playlist's id.
    fn create_playlist(&self, name: &str) -> Result<String, SourceError>;
    fn delete_playlist(&self, playlist_id: &str) -> Result<(), SourceError>;
    fn add_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), SourceError>;
    /// `track` comes from [`Self::playlist_tracks`], so it knows its place in the playlist.
    fn remove_from_playlist(&self, playlist_id: &str, track: &Track) -> Result<(), SourceError>;
    fn favorite_ids(&self) -> Result<Vec<String>, SourceError>;
    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError>;
    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError>;
    /// Plain or LRC lyrics from the source itself; `None` when it has none.
    fn lyrics(&self, track: &Track) -> Result<Option<String>, SourceError>;
    /// Tells the source that `track` was heard at `played_at_ms` (Unix milliseconds).
    fn report_play(&self, track_id: &str, played_at_ms: u64) -> Result<(), SourceError>;
}
