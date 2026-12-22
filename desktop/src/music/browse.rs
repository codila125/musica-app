//! What library, artist and playlist pages list besides tracks.

use std::fmt;

use super::Track;

#[derive(Clone, PartialEq, Eq)]
pub struct AlbumSummary {
    pub id: String,
    pub name: String,
    pub artist: Option<String>,
    pub year: Option<u32>,
    pub artwork_url: Option<String>,
}

impl fmt::Debug for AlbumSummary {
    /// Leaves the address of the picture out, because it can carry a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("AlbumSummary")
            .field("id", &self.id)
            .field("name", &self.name)
            .finish_non_exhaustive()
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct ArtistSummary {
    pub id: String,
    pub name: String,
    pub artwork_url: Option<String>,
}

impl fmt::Debug for ArtistSummary {
    /// Leaves the address of the picture out, because it can carry a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ArtistSummary")
            .field("id", &self.id)
            .field("name", &self.name)
            .finish_non_exhaustive()
    }
}

/// The albums an artist appears on and all of their tracks.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ArtistDetail {
    pub albums: Vec<AlbumSummary>,
    pub tracks: Vec<Track>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlaylistSummary {
    pub id: String,
    pub name: String,
    pub track_count: usize,
}
