//! What library, artist and playlist pages list besides tracks.

use super::Track;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AlbumSummary {
    pub id: String,
    pub name: String,
    pub artist: Option<String>,
    pub year: Option<u32>,
    pub artwork_url: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ArtistSummary {
    pub id: String,
    pub name: String,
    pub artwork_url: Option<String>,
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
