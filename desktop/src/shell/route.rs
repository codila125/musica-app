//! The pages that open from a tab's first page.

use crate::music::SourceKind;

/// Something in a source that has a page of its own.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Target {
    pub source: SourceKind,
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Route {
    Album(Target),
    Artist(Target),
    Playlist(Target),
    Favorites(SourceKind),
}
