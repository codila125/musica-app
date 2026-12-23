//! The rim of the record as a line to seek along, with the sun as its playhead.

use crate::ui::horizon::{RimPoint, rim_angle_for, rim_point_at, rim_radius};
use crate::ui::slider::Share;

/// The line runs this far above the record's own rim.
pub const RIM_LIFT: f32 = 10.0;
pub const RIM_SUN_RADIUS: f32 = 19.0;
/// How far from the line the pointer may press.
const REACH: f32 = 26.0;
/// Room for the times at both ends of the line.
const TIMES_WIDTH: f32 = 74.0;
const LONGEST_HALF: f32 = 430.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SeekCurve {
    pub radius: f32,
    pub half_width: f32,
    pub half_angle: f32,
}

impl SeekCurve {
    /// The line over the rim of a record that spans `width`.
    pub fn over_rim(width: f32) -> Self {
        let radius = rim_radius(width) + RIM_LIFT;
        let half_width = (width / 2.0 - TIMES_WIDTH).min(LONGEST_HALF);
        Self {
            radius,
            half_width,
            half_angle: rim_angle_for(half_width, radius),
        }
    }

    /// How far around the record the sun stands, from the top of the rim.
    pub fn angle_at(self, share: Share) -> f32 {
        share.get().mul_add(2.0, -1.0) * self.half_angle
    }

    pub fn end(self) -> RimPoint {
        rim_point_at(self.half_angle, self.radius)
    }

    /// The share under a pointer this far sideways from the top of the rim.
    pub fn share_at(self, offset: f32) -> Share {
        let angle = rim_angle_for(offset, self.radius);
        Share::new(f32::midpoint(angle / self.half_angle, 1.0))
    }

    /// Whether a pointer, measured from the top of the line, is close enough to take the sun.
    pub fn is_near(self, offset: f32, below: f32) -> bool {
        let distance = offset.hypot(self.radius - below);
        (distance - self.radius).abs() <= REACH && offset.abs() <= self.half_width + REACH
    }
}

/// How much of a song has been played.
pub fn played_share(position_seconds: f64, duration_seconds: f64) -> Share {
    if duration_seconds <= 0.0 {
        return Share::default();
    }
    #[expect(
        clippy::cast_possible_truncation,
        reason = "a share of a line needs no more than an f32 holds"
    )]
    Share::new((position_seconds / duration_seconds) as f32)
}

/// "3:07", or "1:02:07" for long recordings.
pub fn clock_text(seconds: f64) -> String {
    #[expect(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "whole seconds of a song are small, and never below zero after the clamp"
    )]
    let whole = seconds.clamp(0.0, 359_999.0) as u64;
    let (hours, minutes, seconds) = (whole / 3600, whole / 60 % 60, whole % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes}:{seconds:02}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_share_it_put_the_sun_at() {
        // Given the line of a wide window
        let curve = SeekCurve::over_rim(1280.0);

        // When the sun is placed along it and the pointer presses right there
        let found = [0.0, 0.25, 0.5, 1.0].map(|share| {
            let point = rim_point_at(curve.angle_at(Share::new(share)), curve.radius);
            curve.share_at(point.offset).get()
        });

        // Then the same shares come back
        for (found, expected) in found.into_iter().zip([0.0, 0.25, 0.5, 1.0]) {
            assert!((found - expected).abs() < 0.001, "{found} for {expected}");
        }
    }

    #[test]
    fn leaves_room_for_the_times_and_stays_short_in_wide_windows() {
        // Given the smallest window and a very wide one
        let widths = [720.0, 2000.0];

        // When the line is laid over each rim
        let halves = widths.map(|width| SeekCurve::over_rim(width).half_width);

        // Then it ends before the times, and is never longer than can be reached at a glance
        assert_eq!(halves, [286.0, 430.0]);
    }

    #[test]
    fn takes_presses_close_to_the_line_only() {
        // Given a line and the point where it ends
        let curve = SeekCurve::over_rim(1000.0);
        let end = curve.end();

        // When the pointer presses on the line, at its end, far below it and beside it
        let is_near = [
            curve.is_near(0.0, 4.0),
            curve.is_near(end.offset, end.drop),
            curve.is_near(0.0, 60.0),
            curve.is_near(490.0, end.drop),
        ];

        // Then only the first two count
        assert_eq!(is_near, [true, true, false, false]);
    }

    #[test]
    fn has_played_nothing_of_a_song_without_a_length() {
        // Given a song whose length is not known yet
        let duration = 0.0;

        // When the played share is worked out
        let share = played_share(12.0, duration);

        // Then the sun waits at the start
        assert_eq!(share, Share::new(0.0));
    }

    #[test]
    fn writes_times_the_way_clocks_do() {
        // Given moments before, inside and beyond an hour
        let moments = [-3.0, 7.9, 187.0, 3727.0];

        // When they are written out
        let texts = moments.map(clock_text);

        // Then hours only show when there are any
        assert_eq!(texts, ["0:00", "0:07", "3:07", "1:02:07"]);
    }
}
