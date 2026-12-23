//! The player the listener sees: the panel at the side, the bar at the bottom, and the large
//! player over the page.

pub mod bar;
mod controls;
mod dial;
pub mod failure;
pub mod full;
mod keys;
mod layout;
mod like_button;
mod lyrics;
mod lyrics_panel;
pub mod panel;
mod pills;
mod play_disc;
mod pulse;
mod queue_drag;
mod queue_panel;
mod queue_song;
mod reorder;
#[cfg(debug_assertions)]
pub mod scenes;
mod seek_curve;
mod seek_view;
mod seeking;
mod song_title;
mod system_controls;
mod volume;

use std::time::Duration;

use rune::{El, Pixels, Tx};

use crate::music::Track;
use crate::shell::layout::{PlayerPresence, WindowClass};
use crate::sleep_timer::SleepTimerDescription;
use crate::state::State;
use crate::ui::motion::travel;
use crate::ui::theme::Theme;

use dial::Dial;
use layout::SidePanel;
use like_button::Burst;
use lyrics::{LyricFollow, LyricsShelf};
use pulse::Pulse;
use queue_drag::QueueDrag;
use seeking::HeldSun;
use system_controls::SystemControls;
pub use system_controls::SystemParts;
use volume::VolumeKeeper;

/// The cover travels between the small players and the large one under this name.
const COVER_FLIGHT: &str = "playing cover";

const GLIDE: Duration = Duration::from_millis(460);

/// What can be open beside the cover in the full player.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Panel {
    Lyrics,
    Queue,
}

/// How much of the player is on screen.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Stage {
    /// The panel at the side, or the bar at the bottom.
    #[default]
    Docked,
    /// Over the page.
    Full(Option<Panel>),
}

/// What the player shows, beside what the player itself knows.
#[derive(Debug, Default)]
pub struct NowPlaying {
    stage: Stage,
    is_sleep_menu_open: bool,
    dial: Dial,
    held_sun: Option<HeldSun>,
    lyrics: LyricsShelf,
    follow: LyricFollow,
    queue_drag: QueueDrag,
    volume: VolumeKeeper,
    pulse: Pulse,
    system: SystemControls,
    burst: Option<Burst>,
}

/// How to draw this frame.
#[derive(Clone, Copy, Debug)]
pub struct Look<'a> {
    pub theme: &'a Theme,
    pub window: (f32, f32),
    /// Device pixels per point.
    pub scale: f32,
}

impl NowPlaying {
    pub const fn stage(&self) -> Stage {
        self.stage
    }

    pub const fn is_sleep_menu_open(&self) -> bool {
        self.is_sleep_menu_open
    }

    pub const fn show_sleep_menu(&mut self, is_open: bool) {
        self.is_sleep_menu_open = is_open;
    }

    pub const fn sleep_timer(&self) -> Option<&SleepTimerDescription> {
        self.pulse.sleep_timer()
    }

    const fn side_panel(&self) -> SidePanel {
        match self.stage {
            Stage::Full(Some(_)) => SidePanel::Open,
            Stage::Full(None) | Stage::Docked => SidePanel::Closed,
        }
    }
}

impl State {
    /// Whether the shell has to make room for the player.
    pub fn player_presence(&self) -> PlayerPresence {
        if self.playback.player().current_track().is_some() {
            PlayerPresence::Shown
        } else {
            PlayerPresence::Hidden
        }
    }

    pub fn open_player(&mut self, panel: Option<Panel>, tx: &mut Tx) {
        if self.playback.player().current_track().is_none() {
            return;
        }
        self.now_playing.stage = Stage::Full(panel);
        if panel == Some(Panel::Lyrics) {
            self.open_lyrics(tx);
        }
    }

    /// Returns whether it was open.
    pub fn close_player(&mut self) -> bool {
        std::mem::take(&mut self.now_playing.stage) != Stage::Docked
    }

    /// Opens lyrics or the queue, or closes them when they are open.
    fn toggle_panel(&mut self, panel: Panel, tx: &mut Tx) {
        let is_open = self.now_playing.stage == Stage::Full(Some(panel));
        self.glide_when_full(tx);
        self.open_player((!is_open).then_some(panel), tx);
    }

    /// The cover and its words travel to their new places instead of springing there.
    fn glide_when_full(&self, tx: &mut Tx) {
        if self.now_playing.stage != Stage::Docked {
            tx.motion_curve(travel(GLIDE));
        }
    }

    fn cover_of(&self, track: &Track, size: f32, scale: f32) -> Option<Pixels> {
        let address = track.artwork_url.as_deref()?;
        Some(self.covers.cover(address, size, scale))
    }
}

/// The player beside or below the page, until the large one takes its place. Fills the place the
/// shell gives it.
pub fn docked(state: &State, look: Look<'_>) -> Option<El> {
    if state.now_playing.stage != Stage::Docked {
        return None;
    }
    let track = state.playback.player().current_track()?;
    match WindowClass::of_width(look.window.0) {
        WindowClass::Large => Some(panel::show(state, look, track)),
        WindowClass::Medium => Some(bar::show(state, look, track)),
    }
}

/// The large player, while it is open.
pub fn over_page(state: &State, look: Look<'_>) -> Option<El> {
    let track = state.playback.player().current_track()?;
    match state.now_playing.stage {
        Stage::Docked => None,
        Stage::Full(panel) => Some(full::show(state, look, (track, panel))),
    }
}

#[cfg(test)]
pub mod tests;
