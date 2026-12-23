//! The words the whole app shares: tracks, albums, artists, and where they come from.

pub mod browse;
pub mod cover_address;
pub mod source;
pub mod track;

pub use browse::{AlbumSummary, ArtistDetail, ArtistSummary, PlaylistSummary};
pub use source::{MusicSource, SourceError, SourceKind, TrackPage};
pub use track::{SortDirection, SortSelection, Track, TrackSort};
