//! How the window is shared between the record at the left, the page and the player.

/// Where the rim of the sideways record peaks, measured from the left edge.
pub const RAIL_PEAK: f32 = 96.0;
/// The record, and the room that keeps words clear of it.
const RAIL_WIDTH: f32 = RAIL_PEAK + 24.0;
const PLAYER_PANEL_WIDTH: f32 = 330.0;
pub const PLAYER_PANEL_GAP: f32 = 16.0;
pub const MINI_PLAYER_HEIGHT: f32 = 66.0;
pub const MINI_PLAYER_GAP: f32 = 22.0;

const LARGE_MIN_WIDTH: f32 = 1000.0;
const TWO_TRACKS_MIN_WIDTH: f32 = 700.0;

/// The strip along the top that macOS draws its window buttons in, and that moves the window.
#[cfg(target_os = "macos")]
pub const TITLE_STRIP: f32 = 34.0;
/// Linux draws a window frame of its own.
#[cfg(not(target_os = "macos"))]
pub const TITLE_STRIP: f32 = 0.0;

/// The two shapes of the window.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WindowClass {
    /// The player is a small bar at the bottom.
    Medium,
    /// The player stays open at the right.
    Large,
}

/// Whether something is playing, on a page that shows the player.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlayerPresence {
    Shown,
    Hidden,
}

/// Room the record and the player take from each side of the window.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Dock {
    pub left: f32,
    pub right: f32,
    /// Height of the mini player and the space around it. Lists end this far above the bottom.
    pub bottom: f32,
    pub top: f32,
}

impl WindowClass {
    pub fn of_width(width: f32) -> Self {
        if width >= LARGE_MIN_WIDTH {
            Self::Large
        } else {
            Self::Medium
        }
    }

    pub const fn album_columns(self) -> usize {
        match self {
            Self::Medium => 3,
            Self::Large => 4,
        }
    }
}

/// How many songs or artists stand side by side. An open player may leave a wide window too little
/// room for two: their names would be cut short.
pub fn track_columns(page_width: f32) -> usize {
    if page_width < TWO_TRACKS_MIN_WIDTH {
        1
    } else {
        2
    }
}

impl Dock {
    pub fn new(class: WindowClass, player: PlayerPresence) -> Self {
        let (right, bottom) = match (player, class) {
            (PlayerPresence::Hidden, _) => (0.0, 0.0),
            (PlayerPresence::Shown, WindowClass::Large) => {
                (PLAYER_PANEL_WIDTH + PLAYER_PANEL_GAP, 0.0)
            }
            (PlayerPresence::Shown, WindowClass::Medium) => {
                (0.0, MINI_PLAYER_HEIGHT + MINI_PLAYER_GAP)
            }
        };
        Self {
            left: RAIL_WIDTH,
            right,
            bottom,
            top: TITLE_STRIP,
        }
    }

    /// Width of the page between the record and the player.
    pub fn page_width(self, window_width: f32) -> f32 {
        window_width - self.left - self.right
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_a_song_at_the_bottom_of_a_narrow_window_room() {
        // Given a narrow window with a song playing
        let class = WindowClass::of_width(720.0);

        // When the dock is measured
        let dock = Dock::new(class, PlayerPresence::Shown);

        // Then the bottom holds the mini player and the sides only the record
        assert!(dock.bottom > MINI_PLAYER_HEIGHT);
        assert!(dock.left > RAIL_PEAK);
        assert_eq!((class, dock.right), (WindowClass::Medium, 0.0));
    }

    #[test]
    fn opens_the_player_at_the_right_of_a_wide_window() {
        // Given a window just wide enough with a song playing
        let class = WindowClass::of_width(1000.0);

        // When the dock is measured
        let dock = Dock::new(class, PlayerPresence::Shown);

        // Then the panel takes the right side and the bottom stays free
        assert!(dock.right > 300.0);
        assert_eq!((class, dock.bottom), (WindowClass::Large, 0.0));
    }

    #[test]
    fn gives_the_player_no_room_when_nothing_plays() {
        // Given a narrow and a wide window
        let classes = [WindowClass::Medium, WindowClass::Large];

        // When the docks are measured with nothing playing
        let docks = classes.map(|class| Dock::new(class, PlayerPresence::Hidden));

        // Then the page has all the room beside the record
        assert_eq!(
            docks.map(|dock| dock.page_width(1200.0)),
            [1200.0 - RAIL_WIDTH; 2]
        );
        assert_eq!(docks.map(|dock| dock.bottom), [0.0; 2]);
    }

    #[test]
    fn puts_songs_side_by_side_only_where_their_names_fit() {
        // Given a window of 1000 points, without and with an open player
        let class = WindowClass::of_width(1000.0);
        let pages = [PlayerPresence::Hidden, PlayerPresence::Shown]
            .map(|player| Dock::new(class, player).page_width(1000.0));

        // When the songs are laid out
        let columns = pages.map(track_columns);

        // Then there are two columns until the player takes the room
        assert_eq!(columns, [2, 1]);
    }
}
