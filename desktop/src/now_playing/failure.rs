//! What the player says when a song does not play.

use rune::El;

use super::Stage;
use crate::platform::audio::PlaybackFailure;
use crate::player::Player;
use crate::state::State;
use crate::ui::notice::Notice;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::Theme;

fn words(failure: PlaybackFailure) -> Notice<State> {
    let notice = match failure {
        PlaybackFailure::Unreachable => {
            Notice::new(Glyph::WifiOff, "Can’t load this song").message("Check your connection.")
        }
        PlaybackFailure::Unplayable => Notice::new(Glyph::MusicOff, "This song can’t be played"),
    };
    notice.action("Try again", |state: &mut State, _| {
        state.play(Player::play);
    })
}

/// The card for a song that failed, which stays until it plays.
pub fn card(state: &State, theme: &Theme) -> Option<El> {
    let failure = state.playback.player().failure()?;
    Some(words(failure).show_card(theme).key("playback failure"))
}

/// The same card for above the docked player; the full player shows its own.
pub fn docked_card(state: &State, theme: &Theme) -> Option<El> {
    if state.now_playing.stage == Stage::Docked {
        card(state, theme)
    } else {
        None
    }
}
