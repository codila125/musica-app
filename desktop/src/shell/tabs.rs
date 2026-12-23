//! The four places to go, and the icons that stand for them.

use crate::ui::picture_files::Glyph;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub enum Tab {
    #[default]
    Home,
    Offline,
    Playlists,
    Settings,
}

/// How a part of an icon moves when its tab opens.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IconMotion {
    /// The door comes up.
    Rise,
    /// The record swings down onto its stand.
    Land,
    /// A line is drawn.
    Draw,
    /// The note falls into place.
    Drop,
    /// The knob turns.
    Turn,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct IconPart {
    pub glyph: Glyph,
    /// Drawn instead while the tab is open.
    pub open_glyph: Option<Glyph>,
    pub motion: IconMotion,
    /// Its place among parts that move one after another.
    pub order: u8,
}

const fn part(glyph: Glyph, open_glyph: Glyph, motion: IconMotion) -> IconPart {
    IconPart {
        glyph,
        open_glyph: Some(open_glyph),
        motion,
        order: 0,
    }
}

const fn groove(glyph: Glyph, order: u8) -> IconPart {
    IconPart {
        glyph,
        open_glyph: None,
        motion: IconMotion::Draw,
        order,
    }
}

static HOME_PARTS: [IconPart; 1] = [part(Glyph::NavHomeA, Glyph::NavHomeAOn, IconMotion::Rise)];
static OFFLINE_PARTS: [IconPart; 1] = [part(
    Glyph::NavOfflineA,
    Glyph::NavOfflineAOn,
    IconMotion::Land,
)];
static PLAYLISTS_PARTS: [IconPart; 4] = [
    groove(Glyph::NavPlaylistsA, 0),
    groove(Glyph::NavPlaylistsB, 1),
    groove(Glyph::NavPlaylistsC, 2),
    IconPart {
        order: 2,
        ..part(
            Glyph::NavPlaylistsD,
            Glyph::NavPlaylistsDOn,
            IconMotion::Drop,
        )
    },
];
static SETTINGS_PARTS: [IconPart; 1] = [part(
    Glyph::NavSettingsA,
    Glyph::NavSettingsAOn,
    IconMotion::Turn,
)];

impl Tab {
    pub const ALL: [Self; 4] = [Self::Home, Self::Offline, Self::Playlists, Self::Settings];

    pub const fn label(self) -> &'static str {
        match self {
            Self::Home => "Home",
            Self::Offline => "Offline",
            Self::Playlists => "Playlists",
            Self::Settings => "Settings",
        }
    }

    /// The part of its icon that stays still, when there is one.
    pub const fn still_glyph(self) -> Option<Glyph> {
        match self {
            Self::Home => Some(Glyph::NavHomeBase),
            Self::Offline => Some(Glyph::NavOfflineBase),
            Self::Playlists | Self::Settings => None,
        }
    }

    pub const fn icon_parts(self) -> &'static [IconPart] {
        match self {
            Self::Home => &HOME_PARTS,
            Self::Offline => &OFFLINE_PARTS,
            Self::Playlists => &PLAYLISTS_PARTS,
            Self::Settings => &SETTINGS_PARTS,
        }
    }
}
