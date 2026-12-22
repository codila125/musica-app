//! Decides when a song was really listened to, so its server can be told.

/// Tracks this short or shorter never count as a play.
const MIN_COUNTED_DURATION_SECONDS: f64 = 30.0;
/// A play counts after half the track, or this much listening on a long track.
const MAX_LISTEN_TO_COUNT_SECONDS: f64 = 240.0;
/// Larger forward jumps between samples are seeks, not listening.
const MAX_PLAYBACK_STEP_SECONDS: f64 = 5.0;

/// How much of the current track has really been heard, so seeks and skips do not count.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ListenTracker {
    track_id: String,
    position_seconds: f64,
    listened_seconds: f64,
    is_counted: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PlaybackSample<'a> {
    pub track_id: &'a str,
    pub position_seconds: f64,
    /// 0 while unknown.
    pub duration_seconds: f64,
}

impl ListenTracker {
    /// Takes the next position. True only on the one that makes this listen count as a play.
    pub fn record(&mut self, sample: PlaybackSample<'_>) -> bool {
        let step = sample.position_seconds - self.position_seconds;
        // A counted track going back to its start (repeat or replay) is heard again.
        let is_heard_again = step < 0.0 && self.is_counted;
        if sample.track_id != self.track_id || is_heard_again {
            *self = Self {
                track_id: sample.track_id.to_owned(),
                position_seconds: sample.position_seconds,
                ..Self::default()
            };
            return false;
        }
        if step > 0.0 && step <= MAX_PLAYBACK_STEP_SECONDS {
            self.listened_seconds += step;
        }
        self.position_seconds = sample.position_seconds;
        let is_newly_counted =
            !self.is_counted && is_enough(self.listened_seconds, sample.duration_seconds);
        self.is_counted |= is_newly_counted;
        is_newly_counted
    }
}

fn is_enough(listened_seconds: f64, duration_seconds: f64) -> bool {
    duration_seconds > MIN_COUNTED_DURATION_SECONDS
        && listened_seconds >= (duration_seconds / 2.0).min(MAX_LISTEN_TO_COUNT_SECONDS)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn heard(seconds: f64) -> ListenTracker {
        ListenTracker {
            track_id: "a".to_owned(),
            position_seconds: seconds,
            listened_seconds: seconds,
            is_counted: false,
        }
    }

    const fn sample(position_seconds: f64, duration_seconds: f64) -> PlaybackSample<'static> {
        PlaybackSample {
            track_id: "a",
            position_seconds,
            duration_seconds,
        }
    }

    #[test]
    fn starts_fresh_when_a_new_track_begins() {
        // Given a listen counted for another track
        let mut listen = ListenTracker {
            track_id: "z".to_owned(),
            is_counted: true,
            ..heard(200.0)
        };

        // When a sample arrives for a different track
        let is_counted = listen.record(sample(3.0, 240.0));

        // Then the new track starts with nothing listened
        assert!(!is_counted);
        let fresh = ListenTracker {
            listened_seconds: 0.0,
            ..heard(3.0)
        };
        assert_eq!(listen, fresh);
    }

    #[test]
    fn adds_normal_progress_to_the_listened_time() {
        // Given a track listened to for 10 seconds
        let mut listen = heard(10.0);

        // When playback moves half a second further
        listen.record(sample(10.5, 240.0));

        // Then the half second counts as listened
        assert_eq!(listen, heard(10.5));
    }

    #[test]
    fn does_not_count_a_seek_forward_as_listening() {
        // Given a track listened to for 10 seconds
        let mut listen = heard(10.0);

        // When the listener seeks ahead to 200 seconds
        let is_counted = listen.record(sample(200.0, 240.0));

        // Then the skipped part is not listened time
        assert!(!is_counted);
        assert!((listen.listened_seconds - 10.0).abs() < 1e-9);
    }

    #[test]
    fn counts_once_half_the_track_was_heard() {
        // Given a four-minute track listened to for just under two minutes
        let mut listen = heard(119.5);

        // When playback crosses the two-minute mark and goes on
        let counted = [
            listen.record(sample(120.0, 240.0)),
            listen.record(sample(120.5, 240.0)),
        ];

        // Then the play is counted, and only once
        assert_eq!(counted, [true, false]);
    }

    #[test]
    fn counts_a_long_track_after_four_minutes() {
        // Given a twenty-minute track listened to for just under four minutes
        let mut listen = heard(239.5);

        // When playback reaches four minutes of listening
        let is_counted = listen.record(sample(240.0, 1200.0));

        // Then the play is counted before the halfway point
        assert!(is_counted);
    }

    #[test]
    fn never_counts_a_track_of_thirty_seconds_or_less() {
        // Given a thirty-second track listened to almost entirely
        let mut listen = heard(29.0);

        // When playback reaches its end
        let is_counted = listen.record(sample(29.5, 30.0));

        // Then the play is not counted
        assert!(!is_counted);
    }

    #[test]
    fn counts_again_when_a_counted_track_starts_over() {
        // Given a counted play near the end of a repeating track
        let mut listen = ListenTracker {
            is_counted: true,
            ..heard(239.0)
        };

        // When the track loops back to its start
        listen.record(sample(0.5, 240.0));

        // Then a new listen begins that can be counted again
        let fresh = ListenTracker {
            listened_seconds: 0.0,
            ..heard(0.5)
        };
        assert_eq!(listen, fresh);
    }

    #[test]
    fn keeps_the_listened_time_when_an_uncounted_track_is_rewound() {
        // Given a track listened to for 60 seconds without being counted
        let mut listen = heard(60.0);

        // When the listener seeks back to 20 seconds
        listen.record(sample(20.0, 240.0));

        // Then the time already listened still counts toward this play
        assert!((listen.listened_seconds - 60.0).abs() < 1e-9);
    }
}
