//! A playable track and the ways a list of them can be ordered.

use std::fmt;

use serde::{Deserialize, Serialize};

/// A playable audio track, resolved from any source.
#[derive(Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Track {
    pub id: String,
    /// A `file://` address, or an `http(s)://` one that may carry a login. Never log it.
    pub uri: String,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_ms: u64,
    pub artwork_url: Option<String>,
    /// Plain or LRC lyrics, when the source sends them along with the track.
    pub lyrics: Option<String>,
    /// Address to ask for lyrics, when the source has one. May carry a login.
    pub lyrics_uri: Option<String>,
    /// Uppercased file format, such as "FLAC".
    pub format: Option<String>,
    /// Unix seconds, for tracks saved for offline listening.
    pub downloaded_at: Option<u64>,
    /// When it joined its library, as text that sorts by time, when the source says so.
    pub added_at: Option<String>,
    /// Loudness normalization gain, when the source has analysed the track.
    pub gain_db: Option<f32>,
    /// This track's place in a server playlist, distinct from its library id.
    pub playlist_entry_id: Option<String>,
}

impl fmt::Debug for Track {
    /// Leaves the addresses out, because they can carry a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Track")
            .field("id", &self.id)
            .field("title", &self.title)
            .finish_non_exhaustive()
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TrackSort {
    Date,
    Length,
    #[default]
    Alphabetical,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SortDirection {
    #[default]
    Ascending,
    Descending,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct SortSelection {
    pub sort: TrackSort,
    pub direction: SortDirection,
}

#[cfg(test)]
mod tests {
    use super::Track;

    #[test]
    fn never_prints_an_address() {
        // Given a song whose addresses carry a login
        let address = "https://music.example.org/stream?token=secret".to_owned();
        let track = Track {
            uri: address.clone(),
            artwork_url: Some(address.clone()),
            lyrics_uri: Some(address),
            ..Track::default()
        };

        // When it is printed
        let printed = format!("{track:?}");

        // Then the login is not in it
        assert!(!printed.contains("secret"));
    }
}
