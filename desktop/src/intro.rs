//! The launch animation: once per start, over the app while it loads underneath.

pub mod view;

use rune::Tx;

/// Long enough for the sun to rise and the name to arrive.
const ENTERING_SECONDS: f64 = 1.45;
/// The record drops and the rest fades; with the last fade the whole stays within the phone's 2.5 s.
const LEAVING_SECONDS: f64 = 0.8;
/// One frame with only the cloth, so that what comes next is seen arriving.
const STARTING_SECONDS: f64 = 0.02;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum Intro {
    /// Also how an app that shows none begins.
    #[default]
    Done,
    Pending,
    Starting {
        until: f64,
    },
    Entering {
        until: f64,
    },
    Leaving {
        until: f64,
    },
}

impl Intro {
    /// Moves on when it is time, and asks to be woken for the next step. Returns whether it did.
    pub fn advance(&mut self, now: f64, tx: &mut Tx) -> bool {
        let (next, until) = match *self {
            Self::Done => return false,
            Self::Pending => {
                let until = now + STARTING_SECONDS;
                (Self::Starting { until }, until)
            }
            Self::Starting { until: due }
            | Self::Entering { until: due }
            | Self::Leaving { until: due }
                if now < due =>
            {
                return false;
            }
            Self::Starting { .. } => {
                let until = now + ENTERING_SECONDS;
                (Self::Entering { until }, until)
            }
            Self::Entering { .. } => {
                let until = now + LEAVING_SECONDS;
                (Self::Leaving { until }, until)
            }
            Self::Leaving { .. } => {
                *self = Self::Done;
                return true;
            }
        };
        *self = next;
        tx.wake_at(until);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn play(intro: &mut Intro, times: &[f64]) -> Vec<Intro> {
        times
            .iter()
            .map(|&now| {
                intro.advance(now, &mut Tx::at(now));
                *intro
            })
            .collect()
    }

    #[test]
    fn plays_once_and_is_over_within_the_phones_length() {
        // Given a fresh start
        let mut intro = Intro::Pending;

        // When the clock runs for two and a half seconds
        let seen = play(&mut intro, &[0.0, 0.03, 1.5, 2.31, 2.5]);

        // Then it has entered, left and finished
        assert!(matches!(
            seen.as_slice(),
            [
                Intro::Starting { .. },
                Intro::Entering { .. },
                Intro::Leaving { .. },
                Intro::Done,
                Intro::Done,
            ]
        ));
    }

    #[test]
    fn waits_until_each_step_is_due() {
        // Given an intro that is entering
        let mut intro = Intro::Entering { until: 2.0 };

        // When the clock has not got there
        let has_moved = intro.advance(1.0, &mut Tx::at(1.0));

        // Then nothing changes
        assert!(!has_moved);
    }
}
