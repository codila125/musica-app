//! Which page a queue came from.

use serde::{Deserialize, Serialize};

use crate::music::SourceKind;

/// Tells queues apart, so each page keeps its own order and a song knows where it was started.
/// Holds ids only, so it is safe to save.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum QueueOrigin {
    Songs(SourceKind),
    Downloads,
    /// Files opened from outside the app.
    Files,
    Favorites(SourceKind),
    Playlist {
        source: SourceKind,
        id: String,
    },
    Album {
        source: SourceKind,
        id: String,
    },
    Artist {
        source: SourceKind,
        id: String,
    },
}
