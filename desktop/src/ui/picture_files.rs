//! The prepared pictures inside the program: textures and icons, one of each for every palette.

use super::palette::PaletteName;

/// Defines a set of pictures, each with one file per palette in the repository's `assets`.
macro_rules! picture_files {
    ($(#[$note:meta])* $set:ident in $folder:literal { $($picture:ident => $file:literal,)+ }) => {
        $(#[$note])*
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
        pub enum $set {
            $($picture,)+
        }

        impl $set {
            #[cfg(test)]
            pub const ALL: &'static [Self] = &[$(Self::$picture,)+];

            /// The encoded picture.
            pub const fn bytes(self, palette: PaletteName) -> &'static [u8] {
                match (self, palette) {
                    $(
                        (Self::$picture, PaletteName::Sunset) => picture_files!(@$folder, "sunset", $file),
                        (Self::$picture, PaletteName::Dusk) => picture_files!(@$folder, "dusk", $file),
                        (Self::$picture, PaletteName::Night) => picture_files!(@$folder, "night", $file),
                    )+
                }
            }
        }
    };
    (@$folder:literal, $palette:literal, $file:literal) => {
        include_bytes!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../assets/images/", $folder, "/", $palette, "/", $file, ".webp"
        ))
    };
}

picture_files! {
    /// The textures things are made of. Their colour is already washed over the grain, so words
    /// stay readable on top.
    Material in "materials" {
        Arc => "arc",
        Cloth => "cloth",
        Danger => "danger",
        Disc => "disc",
        Fleck => "fleck",
        Line => "line",
        Muted => "muted",
        Outline => "outline",
        Play => "play",
        Primary => "primary",
        Rail => "rail",
        Raised => "raised",
        Record => "record",
        SunSmall => "sun-small",
        Sun => "sun",
        Surface => "surface",
    }
}

picture_files! {
    /// Every icon, baked once per palette so its grain matches the material around it.
    Glyph in "glyphs" {
        Add => "add",
        Album => "album",
        ArrowBack => "arrow-back",
        Artist => "artist",
        Bedtime => "bedtime",
        Check => "check",
        ChevronRight => "chevron-right",
        Close => "close",
        Delete => "delete",
        Dns => "dns",
        Download => "download",
        DownloadDone => "download-done",
        DragIndicator => "drag-indicator",
        Edit => "edit",
        Error => "error",
        Favorite => "favorite",
        FavoriteFilled => "favorite-filled",
        FolderOpen => "folder-open",
        KeyboardArrowDown => "keyboard-arrow-down",
        LibraryMusic => "library-music",
        LinkOff => "link-off",
        Lyrics => "lyrics",
        MoreVert => "more-vert",
        MusicNote => "music-note",
        MusicOff => "music-off",
        NavHomeA => "nav-home-a",
        NavHomeAOn => "nav-home-a-on",
        NavHomeBase => "nav-home-base",
        NavOfflineA => "nav-offline-a",
        NavOfflineAOn => "nav-offline-a-on",
        NavOfflineBase => "nav-offline-base",
        NavPlaylistsA => "nav-playlists-a",
        NavPlaylistsB => "nav-playlists-b",
        NavPlaylistsC => "nav-playlists-c",
        NavPlaylistsD => "nav-playlists-d",
        NavPlaylistsDOn => "nav-playlists-d-on",
        NavSettingsA => "nav-settings-a",
        NavSettingsAOn => "nav-settings-a-on",
        Next => "next",
        Pause => "pause",
        Play => "play",
        PlaylistAdd => "playlist-add",
        PlaylistPlay => "playlist-play",
        PlaylistRemove => "playlist-remove",
        QueueMusic => "queue-music",
        Refresh => "refresh",
        RepeatOne => "repeat-one",
        Search => "search",
        Share => "share",
        Shuffle => "shuffle",
        Spinner => "spinner",
        SwapVert => "swap-vert",
        Visibility => "visibility",
        VisibilityOff => "visibility-off",
        WifiOff => "wifi-off",
    }
}
