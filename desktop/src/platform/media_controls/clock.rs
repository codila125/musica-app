use std::time::{Duration, Instant};

/// A position this far from where the system thinks the track is counts as a jump.
const JUMP_SECONDS: f64 = 1.0;
/// macOS counts along by itself. MPRIS clients only see the last position they were given.
const REFRESH: Option<Duration> = if cfg!(target_os = "linux") {
    Some(Duration::from_secs(1))
} else {
    None
};

/// The position the system was last told, and where the track must be since then.
#[derive(Debug, Default)]
pub struct Clock {
    last: Option<Moment>,
}

#[derive(Clone, Copy, Debug)]
struct Moment {
    position: f64,
    is_playing: bool,
    time: Instant,
}

impl Clock {
    pub fn at(&self, now: Instant) -> f64 {
        self.last.map_or(0.0, |last| {
            let passed = if last.is_playing {
                now.duration_since(last.time)
            } else {
                Duration::ZERO
            };
            last.position + passed.as_secs_f64()
        })
    }

    /// Takes the real position. Says whether the system has to hear about it.
    pub fn set(&mut self, position: f64, is_playing: bool, now: Instant) -> bool {
        let is_news = self.last.is_none_or(|last| {
            let is_jump = (self.at(now) - position).abs() > JUMP_SECONDS;
            let is_old = REFRESH.is_some_and(|refresh| now.duration_since(last.time) >= refresh);
            last.is_playing != is_playing || is_jump || (is_playing && is_old)
        });
        if is_news {
            self.last = Some(Moment {
                position,
                is_playing,
                time: now,
            });
        }
        is_news
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speaks_up_only_when_the_system_would_be_wrong() {
        // Given a track the system believes is playing from second 10
        let start = Instant::now();
        let after = |milliseconds| start + Duration::from_millis(milliseconds);
        let mut clock = Clock::default();
        let is_first_news = clock.set(10.0, true, start);

        // When it plays on, jumps, pauses, and stays paused
        let news = [
            clock.set(10.5, true, after(500)),
            clock.set(60.0, true, after(600)),
            clock.set(60.1, false, after(700)),
            clock.set(60.1, false, after(9_000)),
        ];

        // Then only the jump and the pause are news
        assert!(is_first_news);
        assert_eq!(news, [false, true, true, false]);
    }

    #[test]
    fn counts_along_while_playing() {
        // Given a track playing from second 10
        let start = Instant::now();
        let mut clock = Clock::default();
        clock.set(10.0, true, start);

        // When two seconds pass, it pauses, and two more pass
        let playing = clock.at(start + Duration::from_secs(2));
        clock.set(12.0, false, start + Duration::from_secs(2));
        let paused = clock.at(start + Duration::from_secs(4));

        // Then it moved only while playing
        assert!((playing - 12.0).abs() < 0.001);
        assert!((paused - 12.0).abs() < 0.001);
    }
}
