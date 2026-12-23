//! Stops the music after a while. Kept in memory only: it should not outlive the running app.

use std::time::{Duration, Instant};

/// The timed-sleep lengths on offer.
pub const SLEEP_TIMER_MINUTES: [u16; 4] = [15, 30, 45, 60];
pub const SLEEP_TIMER_TITLE: &str = "Sleep timer";
pub const SLEEP_TIMER_MESSAGE: &str = "Music stops when the timer ends.";
pub const TURN_OFF_SLEEP_TIMER: &str = "Turn off timer";

const SECONDS_PER_MINUTE: u64 = 60;
const MILLISECONDS_PER_MINUTE: u128 = 60_000;
/// A timed sleep fades the volume out across this last stretch.
const FADE_OUT: Duration = Duration::from_secs(10);
/// Covers the time between position reports, so the pause lands before the next track starts.
const END_OF_TRACK_MARGIN_SECONDS: f64 = 1.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SleepChoice {
    Minutes(u16),
    EndOfTrack,
}

impl SleepChoice {
    /// "15 minutes" or "End of track".
    pub fn label(self) -> String {
        match self {
            Self::Minutes(minutes) => format!("{minutes} minutes"),
            Self::EndOfTrack => "End of track".to_owned(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SleepTimer {
    #[default]
    Off,
    Timed {
        ends_at: Instant,
        minutes: u16,
    },
    EndOfTrack,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SleepCheck {
    pub now: Instant,
    pub is_playing: bool,
    pub position_seconds: f64,
    /// 0 while unknown.
    pub duration_seconds: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SleepAction {
    Continue,
    Pause,
    /// Turns off a timer that ended while paused, so a later resume is not cut short.
    Cancel,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SleepTimerDescription {
    /// Shown on the button while a timed sleep counts down, such as "13m".
    pub countdown: Option<String>,
    /// What the button is called for someone who cannot see it.
    pub label: String,
}

impl SleepTimer {
    pub fn start(choice: SleepChoice, now: Instant) -> Self {
        match choice {
            SleepChoice::EndOfTrack => Self::EndOfTrack,
            SleepChoice::Minutes(minutes) => Self::Timed {
                ends_at: now + Duration::from_secs(u64::from(minutes) * SECONDS_PER_MINUTE),
                minutes,
            },
        }
    }

    /// What the listener picked, to mark it in the menu.
    pub const fn choice(self) -> Option<SleepChoice> {
        match self {
            Self::Off => None,
            Self::Timed { minutes, .. } => Some(SleepChoice::Minutes(minutes)),
            Self::EndOfTrack => Some(SleepChoice::EndOfTrack),
        }
    }

    pub fn action(self, check: SleepCheck) -> SleepAction {
        let is_over = match self {
            Self::Off => false,
            Self::Timed { ends_at, .. } => check.now >= ends_at,
            Self::EndOfTrack => {
                let remaining = check.duration_seconds - check.position_seconds;
                check.is_playing
                    && check.duration_seconds > 0.0
                    && remaining <= END_OF_TRACK_MARGIN_SECONDS
            }
        };
        match (is_over, check.is_playing) {
            (false, _) => SleepAction::Continue,
            (true, true) => SleepAction::Pause,
            (true, false) => SleepAction::Cancel,
        }
    }

    /// The share of the volume a timed sleep leaves, from 1 down to 0 as it ends.
    pub fn fade(self, now: Instant) -> f32 {
        match self {
            Self::Off | Self::EndOfTrack => 1.0,
            Self::Timed { ends_at, .. } => {
                let left = ends_at.saturating_duration_since(now);
                left.div_duration_f32(FADE_OUT).min(1.0)
            }
        }
    }

    pub fn describe(self, now: Instant) -> SleepTimerDescription {
        let (countdown, label) = match self {
            Self::Off => (None, "Sleep timer off".to_owned()),
            Self::EndOfTrack => (None, "Sleep timer, at the end of this track".to_owned()),
            Self::Timed { ends_at, .. } => {
                let left = ends_at.saturating_duration_since(now);
                let minutes = left.as_millis().div_ceil(MILLISECONDS_PER_MINUTE);
                let unit = if minutes == 1 { "minute" } else { "minutes" };
                (
                    Some(format!("{minutes}m")),
                    format!("Sleep timer, {minutes} {unit} left"),
                )
            }
        };
        SleepTimerDescription { countdown, label }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINUTE: Duration = Duration::from_mins(1);

    fn check(now: Instant) -> SleepCheck {
        SleepCheck {
            now,
            is_playing: true,
            position_seconds: 30.0,
            duration_seconds: 200.0,
        }
    }

    fn one_minute(now: Instant) -> SleepTimer {
        SleepTimer::start(SleepChoice::Minutes(1), now)
    }

    #[test]
    fn ends_the_chosen_minutes_from_now() {
        // Given the current time
        let now = Instant::now();

        // When a 15-minute timer starts
        let timer = SleepTimer::start(SleepChoice::Minutes(15), now);

        // Then it ends 15 minutes later and remembers the choice
        let ends_at = now + 15 * MINUTE;
        assert_eq!(
            timer,
            SleepTimer::Timed {
                ends_at,
                minutes: 15
            }
        );
        assert_eq!(timer.choice(), Some(SleepChoice::Minutes(15)));
    }

    #[test]
    fn lets_playback_continue_without_a_timer() {
        // Given no sleep timer
        let timer = SleepTimer::Off;

        // When playback is checked
        let action = timer.action(check(Instant::now()));

        // Then nothing happens
        assert_eq!(action, SleepAction::Continue);
    }

    #[test]
    fn lets_playback_continue_before_a_timed_sleep_ends() {
        // Given a timer ending in a minute
        let now = Instant::now();

        // When playback is checked half a minute in
        let action = one_minute(now).action(check(now + MINUTE / 2));

        // Then playback continues
        assert_eq!(action, SleepAction::Continue);
    }

    #[test]
    fn pauses_once_a_timed_sleep_ends() {
        // Given a timer ending in a minute
        let now = Instant::now();

        // When playback is checked after that minute
        let action = one_minute(now).action(check(now + MINUTE));

        // Then playback pauses
        assert_eq!(action, SleepAction::Pause);
    }

    #[test]
    fn cancels_a_timed_sleep_that_ends_while_paused() {
        // Given a timer ending in a minute
        let now = Instant::now();

        // When it ends while the listener has paused
        let action = one_minute(now).action(SleepCheck {
            is_playing: false,
            ..check(now + MINUTE)
        });

        // Then the timer is cancelled instead of pausing a later resume
        assert_eq!(action, SleepAction::Cancel);
    }

    #[test]
    fn pauses_within_the_last_second_of_the_track() {
        // Given an end-of-track timer
        let timer = SleepTimer::EndOfTrack;

        // When the track is five seconds, then half a second from its end
        let now = Instant::now();
        let actions = [195.0, 199.5].map(|position_seconds| {
            timer.action(SleepCheck {
                position_seconds,
                ..check(now)
            })
        });

        // Then playback pauses only the second time
        assert_eq!(actions, [SleepAction::Continue, SleepAction::Pause]);
    }

    #[test]
    fn waits_while_the_track_length_is_unknown() {
        // Given an end-of-track timer
        let timer = SleepTimer::EndOfTrack;

        // When the track has just loaded with no duration yet
        let action = timer.action(SleepCheck {
            position_seconds: 0.0,
            duration_seconds: 0.0,
            ..check(Instant::now())
        });

        // Then playback continues
        assert_eq!(action, SleepAction::Continue);
    }

    #[test]
    fn fades_out_across_the_last_ten_seconds() {
        // Given a timer ending in a minute
        let now = Instant::now();
        let timer = one_minute(now);

        // When eleven, five and no seconds remain
        let fades = [49, 55, 60].map(|passed| timer.fade(now + Duration::from_secs(passed)));

        // Then the volume is whole, half and gone
        assert_eq!(fades, [1.0, 0.5, 0.0]);
    }

    #[test]
    fn keeps_full_volume_for_an_end_of_track_timer() {
        // Given an end-of-track timer
        let timer = SleepTimer::EndOfTrack;

        // When the fade is read
        let fade = timer.fade(Instant::now());

        // Then the volume is untouched
        assert!((fade - 1.0).abs() < f32::EPSILON);
    }

    #[test]
    fn shows_the_minutes_left_rounded_up() {
        // Given a 30-minute timer
        let now = Instant::now();
        let timer = SleepTimer::start(SleepChoice::Minutes(30), now);

        // When it is described with 12 and a half, and with half a minute left
        let later = timer.describe(now + MINUTE * 35 / 2);
        let last = timer.describe(now + MINUTE * 59 / 2);

        // Then the minutes are rounded up and named correctly
        assert_eq!(later.countdown.as_deref(), Some("13m"));
        assert_eq!(later.label, "Sleep timer, 13 minutes left");
        assert_eq!(last.label, "Sleep timer, 1 minute left");
    }

    #[test]
    fn describes_the_other_timers_without_a_countdown() {
        // Given no timer and an end-of-track timer
        let timers = [SleepTimer::Off, SleepTimer::EndOfTrack];

        // When they are described
        let now = Instant::now();
        let [off, end_of_track] = timers.map(|timer| timer.describe(now));

        // Then the words say so and nothing counts down
        assert_eq!(off.label, "Sleep timer off");
        assert_eq!(end_of_track.label, "Sleep timer, at the end of this track");
        assert_eq!((off.countdown, end_of_track.countdown), (None, None));
    }

    #[test]
    fn names_each_choice() {
        // Given the choices on offer
        let choices = [SleepChoice::Minutes(45), SleepChoice::EndOfTrack];

        // When they are named
        let labels = choices.map(SleepChoice::label);

        // Then they read as on the phone
        assert_eq!(labels, ["45 minutes", "End of track"]);
    }
}
