//! Where in the song playback is, also between the engine's reports.

use std::time::{Duration, Instant};

/// Longest time the position runs on by itself; the engine reports about four times a second.
const MAX_RUN_ON: Duration = Duration::from_secs(1);
/// How long after a load or seek a report may still be about the old position.
const JUMP_SETTLES_WITHIN: Duration = Duration::from_secs(1);
/// A report this far from where playback jumped to is about the old position.
const JUMP_TOLERANCE_SECONDS: f64 = 2.0;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Progress {
    pub position_seconds: f64,
    /// 0 while unknown.
    pub duration_seconds: f64,
}

#[derive(Debug, Default)]
pub struct Playhead {
    seconds: f64,
    /// When `seconds` was true, while the song moves on from it.
    moving_since: Option<Instant>,
    /// When playback was last sent somewhere else, until the engine reports from there.
    jumped_at: Option<Instant>,
    duration: Option<f64>,
}

impl Playhead {
    pub fn at(&self, now: Instant) -> f64 {
        let run_on = self.moving_since.map_or(Duration::ZERO, |since| {
            now.saturating_duration_since(since).min(MAX_RUN_ON)
        });
        let seconds = self.seconds + run_on.as_secs_f64();
        self.duration
            .map_or(seconds, |duration| seconds.min(duration.max(self.seconds)))
    }

    pub const fn duration(&self) -> Option<f64> {
        self.duration
    }

    /// Playback was sent to `seconds`; it holds still there until the engine reports.
    pub const fn jump(&mut self, seconds: f64, now: Instant) {
        self.seconds = seconds;
        self.moving_since = None;
        self.jumped_at = Some(now);
    }

    /// Holds the position still, for a pause or while data is missing.
    pub fn hold(&mut self, now: Instant) {
        self.seconds = self.at(now);
        self.moving_since = None;
    }

    /// Takes over the engine's report. False when it is still about the position before a jump.
    pub fn report(&mut self, progress: Progress, now: Instant) -> bool {
        let is_settling = self
            .jumped_at
            .is_some_and(|at| now.saturating_duration_since(at) < JUMP_SETTLES_WITHIN);
        let distance = (progress.position_seconds - self.seconds).abs();
        if is_settling && distance > JUMP_TOLERANCE_SECONDS {
            return false;
        }
        self.seconds = progress.position_seconds;
        self.moving_since = Some(now);
        self.jumped_at = None;
        if progress.duration_seconds > 0.0 {
            self.duration = Some(progress.duration_seconds);
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn report(position_seconds: f64) -> Progress {
        Progress {
            position_seconds,
            duration_seconds: 200.0,
        }
    }

    fn assert_close(actual: f64, expected: f64) {
        assert!((actual - expected).abs() < 1e-6, "{actual} vs {expected}");
    }

    #[test]
    fn moves_on_between_reports() {
        // Given a report of 10 seconds
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.report(report(10.0), now);

        // When 200 milliseconds pass
        let seconds = playhead.at(now + Duration::from_millis(200));

        // Then the position moved with them
        assert_close(seconds, 10.2);
    }

    #[test]
    fn stops_moving_when_the_reports_stop() {
        // Given a report of 10 seconds
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.report(report(10.0), now);

        // When a minute passes without another
        let seconds = playhead.at(now + Duration::from_mins(1));

        // Then the position ran on for a second only
        assert_close(seconds, 11.0);
    }

    #[test]
    fn never_passes_the_end() {
        // Given a report just before the end
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.report(report(199.9), now);

        // When half a second passes
        let seconds = playhead.at(now + Duration::from_millis(500));

        // Then the position stays at the end
        assert_close(seconds, 200.0);
    }

    #[test]
    fn holds_still_where_it_was() {
        // Given a position that moves
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.report(report(10.0), now);

        // When it is held after half a second
        playhead.hold(now + Duration::from_millis(500));

        // Then it stays there
        assert_close(playhead.at(now + Duration::from_secs(9)), 10.5);
    }

    #[test]
    fn ignores_a_report_from_before_a_jump() {
        // Given a seek from 100 to 20 seconds
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.report(report(100.0), now);
        playhead.jump(20.0, now);

        // When a report sent before the seek arrives
        let is_taken = playhead.report(report(100.2), now);

        // Then the position stays where the listener put it
        assert!(!is_taken);
        assert_close(playhead.at(now), 20.0);
    }

    #[test]
    fn believes_the_engine_once_a_jump_had_time_to_settle() {
        // Given a seek to 20 seconds that the engine could not follow
        let now = Instant::now();
        let mut playhead = Playhead::default();
        playhead.jump(20.0, now);

        // When it still reports 100 seconds a while later
        let later = now + Duration::from_secs(2);
        playhead.report(report(100.0), later);

        // Then that is the position
        assert_close(playhead.at(later), 100.0);
    }
}
