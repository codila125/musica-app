//! Moving the sun along the line: by dragging, clicking and with the keyboard.

use std::time::Instant;

use rune::{Phase, Tx};

use super::dial::Dial;
use crate::player::Progress;
use crate::state::State;
use crate::ui::slider::Share;

/// How far one arrow key moves the song.
const STEP_SECONDS: f64 = 10.0;

/// The sun while the listener holds it. The song only moves once it is let go.
#[derive(Clone, Debug, PartialEq)]
pub struct HeldSun {
    /// A song that ends meanwhile must not pass the place on to the next one.
    track_id: String,
    share: Share,
}

fn progress_at(share: Share, duration_seconds: f64) -> Progress {
    Progress {
        position_seconds: f64::from(share.get()) * duration_seconds,
        duration_seconds,
    }
}

impl State {
    fn song_progress(&self) -> Progress {
        self.playback.player().progress(Instant::now())
    }

    pub(super) const fn is_sun_held(&self) -> bool {
        self.now_playing.held_sun.is_some()
    }

    /// Follows a pointer that pressed the line. Growing the sun needs the view, moving it does
    /// not.
    pub(super) fn drag_sun(&mut self, share: Share, phase: Phase, tx: &mut Tx) {
        let duration = self.song_progress().duration_seconds;
        let Some(track) = self.playback.player().current_track() else {
            return;
        };
        if duration <= 0.0 {
            return;
        }
        let track_id = track.id.clone();
        match phase {
            Phase::Up => {
                self.let_go_of_sun();
                return;
            }
            Phase::Move if self.now_playing.held_sun.is_none() => return,
            Phase::Move => tx.live_only(),
            Phase::Down => {}
        }
        self.now_playing.dial.show(progress_at(share, duration));
        self.now_playing.held_sun = Some(HeldSun { track_id, share });
    }

    /// Puts the sun back where the song is, as when the drag was taken away.
    pub(super) fn drop_sun(&mut self) {
        self.now_playing.held_sun = None;
        self.show_progress();
    }

    fn let_go_of_sun(&mut self) {
        let Some(held) = self.now_playing.held_sun.take() else {
            return;
        };
        let player = self.playback.player();
        let is_same_song = player
            .current_track()
            .is_some_and(|track| track.id == held.track_id);
        if is_same_song {
            let duration = self.song_progress().duration_seconds;
            self.seek_to(progress_at(held.share, duration).position_seconds);
        } else {
            self.show_progress();
        }
    }

    /// Moves the song to a moment, as from a sung line or the system's own controls.
    pub(super) fn seek_to(&mut self, seconds: f64) {
        self.play(|player, now| player.seek(seconds, now));
        self.show_live_activity();
        self.show_progress();
        self.now_playing.pulse.tell_soon();
    }

    pub(super) fn step_sun(&mut self, steps: i32) {
        let progress = self.song_progress();
        self.seek_to(f64::from(steps).mul_add(STEP_SECONDS, progress.position_seconds));
    }

    /// Brings the line and the times up to date, unless the listener holds the sun.
    pub(super) fn show_progress(&mut self) {
        if !self.is_sun_held() {
            let progress = self.song_progress();
            self.now_playing.dial.show(progress);
        }
    }
}

impl Dial {
    /// Where a pointer at `x` puts the sun on the straight line.
    pub fn share_on_line(x: f32) -> Share {
        Share::new(x / Self::LINE_LENGTH)
    }
}

#[cfg(test)]
mod tests {
    use rune::{Phase, Tx};

    use crate::now_playing::tests::playing;
    use crate::player::Player;
    use crate::player::test_support::EngineCall;
    use crate::ui::slider::Share;

    #[test]
    fn moves_the_song_only_when_the_sun_is_let_go() {
        // Given a 200-second song that plays
        let mut bench = playing(&["a", "b"]);
        bench.engine.take_calls();
        let mut tx = Tx::default();

        // When the sun is dragged to the middle and let go
        bench.state.drag_sun(Share::new(0.2), Phase::Down, &mut tx);
        bench.state.drag_sun(Share::new(0.5), Phase::Move, &mut tx);
        let while_held = bench.engine.take_calls();
        bench.state.drag_sun(Share::new(0.5), Phase::Up, &mut tx);

        // Then the song moves once, to where the sun was left
        assert_eq!(while_held, []);
        assert_eq!(bench.engine.take_calls(), [EngineCall::Seek(100.0)]);
    }

    #[test]
    fn does_not_move_the_song_that_started_meanwhile() {
        // Given the sun held while its song gives way to the next
        let mut bench = playing(&["a", "b"]);
        let mut tx = Tx::default();
        bench.state.drag_sun(Share::new(0.9), Phase::Down, &mut tx);
        bench.state.play(Player::next);
        bench.engine.take_calls();

        // When it is let go
        bench.state.drag_sun(Share::new(0.9), Phase::Up, &mut tx);

        // Then the new song plays on from its start
        assert_eq!(bench.engine.take_calls(), []);
    }

    #[test]
    fn steps_by_ten_seconds_and_stops_at_the_start() {
        // Given a song that just started
        let mut bench = playing(&["a"]);
        bench.engine.take_calls();

        // When it is moved three steps ahead and far back
        bench.state.step_sun(3);
        bench.state.step_sun(-40);

        // Then it moves to half a minute, and to its start
        let calls = bench.engine.take_calls();
        assert_eq!(calls, [EngineCall::Seek(30.0), EngineCall::Seek(0.0)]);
    }
}
