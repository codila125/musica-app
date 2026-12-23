//! What happens to the player as time passes: the sun moves, the record turns, lyrics follow.
//! While nothing plays, or nobody looks, nothing here runs.

use std::sync::Arc;
use std::time::{Duration, Instant};

use rune::{Tx, WakeKey};

use super::{Panel, Stage};
use crate::music::Track;
use crate::platform::audio::AudioEvent;
use crate::player::PlaybackStatus;
use crate::player::Player;
use crate::sleep_timer::{SleepTimer, SleepTimerDescription};
use crate::state::State;
use crate::ui::motion::Motion;

/// Steps of the record that fills the window: slow turning needs no more, and each costs power.
const TURNING_STEP: f64 = 0.05;
/// The rim of the small record in the panel moves by less than two pixels in this time.
const PANEL_TURNING_STEP: f64 = 0.2;
/// While no record turns, only the sun and the time move, and both are slow.
const STILL_STEP: f64 = 0.5;
/// Shorter waits for the song show no spinner, so skipping does not flicker.
const WAIT_BEFORE_SPINNER: f64 = 0.4;
const SLEEP_TIMER_STEP: f64 = 1.0;
/// How often the system's own controls hear where the song is.
const TELL_STEP: f64 = 0.25;

const STEP_WAKE: WakeKey = WakeKey::new(0x4e50_0001);
const SPINNER_WAKE: WakeKey = WakeKey::new(0x4e50_0002);
const SLEEP_TIMER_WAKE: WakeKey = WakeKey::new(0x4e50_0003);

/// The player beside or below the page, whichever the window has room for.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Berth {
    #[default]
    Bar,
    /// Shows a record, which turns.
    Panel,
}

#[derive(Debug, Default)]
pub struct Pulse {
    /// The song the open panel and the held things belong to.
    song: Option<Arc<Track>>,
    berth: Berth,
    next_step: f64,
    waiting_since: Option<f64>,
    is_waiting_long: bool,
    sleep_timer: Option<SleepTimerDescription>,
    next_tell: f64,
}

/// What the engine's reports can change in the window.
#[derive(Debug, PartialEq)]
struct Glance {
    status: Option<PlaybackStatus>,
    track: Option<String>,
    duration: u64,
    is_buffering: bool,
    timer: SleepTimer,
}

impl Pulse {
    /// Whether the song has kept the listener waiting long enough to say so.
    pub const fn is_waiting_long(&self) -> bool {
        self.is_waiting_long
    }

    pub const fn sleep_timer(&self) -> Option<&SleepTimerDescription> {
        self.sleep_timer.as_ref()
    }

    /// Lets the system's own controls hear about a jump without delay.
    pub const fn tell_soon(&mut self) {
        self.next_tell = 0.0;
    }
}

impl State {
    /// Hears which of the small players is on screen now.
    pub(super) fn moor(&mut self, berth: Berth, tx: &mut Tx) {
        tx.live_only();
        let pulse = &mut self.now_playing.pulse;
        if pulse.berth != berth {
            pulse.berth = berth;
            pulse.next_step = 0.0;
            tx.wake_at_key(STEP_WAKE, tx.clock());
        }
    }

    /// Takes in what the audio engine reports. Answers whether the window shows anything about it
    /// that does not move by itself: positions arrive all the time.
    pub fn hear_and_look(&mut self, event: AudioEvent, tx: &mut Tx) -> bool {
        let before = self.glance();
        self.hear(event);
        tx.wake_after_key(STEP_WAKE, Duration::ZERO);
        self.glance() != before
    }

    fn glance(&self) -> Glance {
        let player = self.playback.player();
        Glance {
            status: player.status(),
            track: player.current_track().map(|track| track.id.clone()),
            duration: player.progress(Instant::now()).duration_seconds.to_bits(),
            is_buffering: player.is_buffering(),
            timer: player.sleep_timer(),
        }
    }

    /// Keeps the player up to date. Runs whenever the app wakes; answers whether the window has
    /// to be built again.
    pub fn follow_playback(&mut self, now: f64, tx: &mut Tx) -> bool {
        let has_changed_song = self.follow_song(tx);
        let has_new_wait = self.follow_waiting(now, tx);
        let has_new_countdown = self.count_down(now, tx);
        self.keep_volume_when_due(now, tx);
        if now >= self.now_playing.pulse.next_tell {
            self.now_playing.pulse.next_tell = now + TELL_STEP;
            self.tell_system();
        }
        if !tx.window_visible() {
            self.covers.let_go_of_unseen();
        }
        let is_seen = tx.window_visible() && self.now_playing.pulse.song.is_some();
        let has_new_line = is_seen && self.follow_lyrics(now, tx);
        if is_seen {
            self.step(now, tx);
        } else {
            self.now_playing.dial.rest();
        }
        has_changed_song || has_new_wait || has_new_countdown || has_new_line
    }

    /// Lyrics and the queue belong to the song they were opened for.
    fn follow_song(&mut self, tx: &mut Tx) -> bool {
        let song = self.playback.player().current_track();
        let is_panel_open = matches!(self.now_playing.stage, Stage::Full(Some(_)));
        let pulse = &mut self.now_playing.pulse;
        if song.map(|song| &song.id) == pulse.song.as_ref().map(|song| &song.id) {
            return false;
        }
        let is_first = pulse.song.is_none();
        pulse.song = song.cloned();
        pulse.next_tell = 0.0;
        if pulse.song.is_none() {
            self.now_playing.stage = Stage::Docked;
            self.now_playing.is_sleep_menu_open = false;
        } else if is_panel_open && !is_first {
            self.glide_when_full(tx);
            self.now_playing.stage = Stage::Full(None);
        }
        self.now_playing.held_sun = None;
        self.now_playing.follow.start_over();
        self.show_progress();
        true
    }

    fn follow_waiting(&mut self, now: f64, tx: &mut Tx) -> bool {
        let is_buffering = self.playback.player().is_buffering();
        let pulse = &mut self.now_playing.pulse;
        let since = is_buffering.then(|| *pulse.waiting_since.get_or_insert(now));
        pulse.waiting_since = since;
        let is_long = since.is_some_and(|since| now >= since + WAIT_BEFORE_SPINNER);
        if let Some(since) = since.filter(|_| !is_long) {
            tx.wake_at_key(SPINNER_WAKE, since + WAIT_BEFORE_SPINNER);
        }
        std::mem::replace(&mut pulse.is_waiting_long, is_long) != is_long
    }

    fn count_down(&mut self, now: f64, tx: &mut Tx) -> bool {
        if self.playback.player().sleep_timer() != SleepTimer::Off {
            self.play(Player::tick);
            tx.wake_at_key(SLEEP_TIMER_WAKE, now + SLEEP_TIMER_STEP);
        }
        self.describe_sleep_timer()
    }

    /// Brings the words on the sleep timer's button up to date. Answers whether they changed.
    pub fn describe_sleep_timer(&mut self) -> bool {
        let timer = self.playback.player().sleep_timer();
        let description = (timer != SleepTimer::Off).then(|| timer.describe(Instant::now()));
        let pulse = &mut self.now_playing.pulse;
        if pulse.sleep_timer == description {
            return false;
        }
        pulse.sleep_timer = description;
        true
    }

    fn step(&mut self, now: f64, tx: &mut Tx) {
        let player = self.playback.player();
        if !player.is_playing() || player.is_buffering() {
            self.now_playing.dial.rest();
            self.show_progress();
            return;
        }
        let is_turning = self.shows_record() && self.appearance.motion() == Motion::Full;
        if now >= self.now_playing.pulse.next_step {
            self.show_progress();
            if is_turning {
                self.now_playing.dial.turn(now);
            } else {
                self.now_playing.dial.rest();
            }
            let step = match self.now_playing.stage {
                _ if !is_turning => STILL_STEP,
                Stage::Docked => PANEL_TURNING_STEP,
                Stage::Full(_) => TURNING_STEP,
            };
            self.now_playing.pulse.next_step = now + step;
        }
        tx.wake_at_key(STEP_WAKE, self.now_playing.pulse.next_step);
    }

    fn shows_record(&self) -> bool {
        self.now_playing.stage != Stage::Docked || self.now_playing.pulse.berth == Berth::Panel
    }

    pub(super) fn shows_lyrics(&self) -> bool {
        self.now_playing.stage == Stage::Full(Some(Panel::Lyrics))
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use crate::now_playing::tests::playing;
    use crate::now_playing::{Panel, Stage};
    use crate::platform::audio::AudioEvent;
    use crate::player::Player;

    #[test]
    fn closes_the_queue_when_the_next_song_starts() {
        // Given the queue open in the full player
        let mut bench = playing(&["a", "b"]);
        let mut tx = Tx::default();
        bench.state.follow_playback(0.0, &mut tx);
        bench.state.open_player(Some(Panel::Queue), &mut tx);

        // When the next song starts
        bench.state.play(Player::next);
        let has_changed = bench.state.follow_playback(0.1, &mut tx);

        // Then the player stays open with its cover alone
        assert!(has_changed);
        assert_eq!(bench.state.now_playing.stage(), Stage::Full(None));
    }

    #[test]
    fn says_that_a_song_keeps_the_listener_waiting_only_after_a_while() {
        // Given a song that has to be fetched
        let mut bench = playing(&["a"]);
        let mut tx = Tx::default();
        bench.state.hear(AudioEvent::Buffering(true));
        bench.state.follow_playback(1.0, &mut tx);

        // When a moment passes, and then half a second
        let is_waiting = [1.2, 1.5].map(|now| {
            bench.state.follow_playback(now, &mut tx);
            bench.state.now_playing.pulse.is_waiting_long()
        });

        // Then the spinner shows only after the longer wait
        assert_eq!(is_waiting, [false, true]);
    }

    #[test]
    fn builds_the_window_again_for_news_and_not_for_every_position() {
        // Given a song that plays
        let mut bench = playing(&["a"]);
        let mut tx = Tx::default();
        let position = |seconds| AudioEvent::Position {
            seconds,
            duration: Some(200.0),
        };
        bench.state.hear_and_look(position(1.0), &mut tx);

        // When the engine reports the next position, and then that data is missing
        let is_news = [position(1.25), AudioEvent::Buffering(true)]
            .map(|event| bench.state.hear_and_look(event, &mut tx));

        // Then only the missing data is news
        assert_eq!(is_news, [false, true]);
    }

    #[test]
    fn changes_nothing_while_the_song_is_paused() {
        // Given a paused song
        let mut bench = playing(&["a"]);
        bench.state.play(Player::pause);
        bench.state.follow_playback(0.0, &mut Tx::default());

        // When time passes
        let mut tx = Tx::default();
        let has_changed = bench.state.follow_playback(1.0, &mut tx);

        // Then the window stays as it is
        assert!(!has_changed);
    }
}
