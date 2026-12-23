//! Seconds, frames and list positions, converted in one place.

use std::sync::{Mutex, MutexGuard, PoisonError};

/// A stereo moment of sound: left, then right.
pub type Frame = [f32; 2];

pub fn seconds_in(frames: u64, rate: u32) -> f64 {
    frames as f64 / f64::from(rate.max(1))
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "clamped at zero, and no track comes near 2^53 frames"
)]
pub fn frames_in(seconds: f64, rate: u32) -> u64 {
    (seconds.max(0.0) * f64::from(rate)).round() as u64
}

/// A 64-bit count as a list position. Saturates, so it can only ever point past the end.
pub fn index(count: u64) -> usize {
    usize::try_from(count).unwrap_or(usize::MAX)
}

pub fn count(length: usize) -> u64 {
    u64::try_from(length).unwrap_or(u64::MAX)
}

#[expect(
    clippy::cast_possible_truncation,
    reason = "sound does not need more precision"
)]
pub const fn sample(value: f64) -> f32 {
    value as f32
}

/// Locks even after another thread panicked: these locks guard plain data that is always whole.
pub fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_between_seconds_and_frames() {
        // Given a position in seconds
        let seconds = 1.5;

        // When it becomes frames and back
        let frames = frames_in(seconds, 44_100);

        // Then nothing is lost, and a time before the start is the start
        assert_eq!(frames, 66_150);
        assert!((seconds_in(frames, 44_100) - seconds).abs() < f64::EPSILON);
        assert_eq!(frames_in(-1.0, 44_100), 0);
    }
}
