//! The entries of a song's menu.

use crate::ui::overlay::MenuItemLook;
use crate::ui::picture_files::Glyph;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    PlayNext,
    AddToQueue,
    AddToPlaylist,
    AddFavorite,
    RemoveFavorite,
    Download,
    CancelDownload,
    OpenAlbum,
    OpenArtist,
    RemoveDownload,
    RemoveFromPlaylist,
}

impl Action {
    pub const fn label(self) -> &'static str {
        match self {
            Self::PlayNext => "Play next",
            Self::AddToQueue => "Add to queue",
            Self::AddToPlaylist => "Add to playlist",
            Self::AddFavorite => "Add to Favorites",
            Self::RemoveFavorite => "Remove from Favorites",
            Self::Download => "Download",
            Self::CancelDownload => "Cancel download",
            Self::OpenAlbum => "Go to album",
            Self::OpenArtist => "Go to artist",
            Self::RemoveDownload => "Remove from downloads",
            Self::RemoveFromPlaylist => "Remove from playlist",
        }
    }

    pub const fn glyph(self) -> Glyph {
        match self {
            Self::PlayNext => Glyph::PlaylistPlay,
            Self::AddToQueue => Glyph::QueueMusic,
            Self::AddToPlaylist => Glyph::PlaylistAdd,
            Self::AddFavorite => Glyph::Favorite,
            Self::RemoveFavorite => Glyph::FavoriteFilled,
            Self::Download => Glyph::Download,
            Self::CancelDownload => Glyph::Close,
            Self::OpenAlbum => Glyph::Album,
            Self::OpenArtist => Glyph::Artist,
            Self::RemoveDownload => Glyph::Delete,
            Self::RemoveFromPlaylist => Glyph::PlaylistRemove,
        }
    }

    pub const fn look(self) -> MenuItemLook {
        match self {
            Self::RemoveDownload | Self::RemoveFromPlaylist => MenuItemLook::Destructive,
            _ => MenuItemLook::Plain,
        }
    }
}
