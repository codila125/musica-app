//! Everything about a playing song that moves by itself. It is written into live values, which
//! draw without building the window again.

use rune::{Live, LiveText};

use super::seek_curve::{SeekCurve, clock_text, played_share};
use crate::player::playhead::Progress;
use crate::ui::slider::Share;

/// Seconds the record takes to turn once.
const TURN_SECONDS: f64 = 360.0;
/// A longer pause between two steps was a pause of the music or a hidden window.
const LONGEST_STEP: f64 = 0.5;
const FULL_TURN: f64 = std::f64::consts::TAU;

/// The song as it plays: how far it is, and how far its record has turned.
#[derive(Clone, Debug)]
pub struct Dial {
    /// The part of the line that has been played, from its start to the sun.
    pub elapsed: Live<[f32; 2]>,
    /// How far around the record the sun stands.
    pub sun_angle: Live<f32>,
    /// How far along a straight line of [`Self::LINE_LENGTH`] the sun stands.
    pub sun_shift: Live<[f32; 2]>,
    pub record_angle: Live<f32>,
    pub position: LiveText,
    pub duration: LiveText,
    pub seconds: Live<f32>,
    share: Share,
    half_angle: f32,
    turned: f64,
    turned_at: Option<f64>,
}

impl Default for Dial {
    fn default() -> Self {
        Self {
            elapsed: Live::new([0.0, 0.0]),
            sun_angle: Live::new(0.0),
            sun_shift: Live::new([0.0, 0.0]),
            record_angle: Live::new(0.0),
            position: LiveText::new("0:00"),
            duration: LiveText::new("0:00"),
            seconds: Live::new(0.0),
            share: Share::default(),
            half_angle: 0.0,
            turned: 0.0,
            turned_at: None,
        }
    }
}

impl Dial {
    /// Length of the straight line in the panel at the side.
    pub const LINE_LENGTH: f32 = 286.0;

    pub fn show(&mut self, progress: Progress) {
        let Progress {
            position_seconds,
            duration_seconds,
        } = progress;
        self.share = played_share(position_seconds, duration_seconds);
        self.position.set(clock_text(position_seconds));
        self.duration.set(clock_text(duration_seconds));
        #[expect(
            clippy::cast_possible_truncation,
            reason = "screen readers say whole seconds"
        )]
        self.seconds.set(position_seconds.floor() as f32);
        self.place_sun();
    }

    /// Fits the line over the rim of a record that spans `width`.
    pub fn fit(&mut self, width: f32) {
        self.half_angle = SeekCurve::over_rim(width).half_angle;
        self.place_sun();
    }

    fn place_sun(&self) {
        let share = self.share.get();
        self.elapsed.set([0.0, share]);
        self.sun_shift.set([share * Self::LINE_LENGTH, 0.0]);
        self.sun_angle
            .set(share.mul_add(2.0, -1.0) * self.half_angle);
    }

    /// Turns the record on by the time since the last step.
    pub fn turn(&mut self, now: f64) {
        if let Some(before) = self.turned_at.replace(now) {
            let step = (now - before).clamp(0.0, LONGEST_STEP);
            self.turned = (step / TURN_SECONDS).mul_add(FULL_TURN, self.turned) % FULL_TURN;
            #[expect(
                clippy::cast_possible_truncation,
                reason = "an angle needs no more than an f32 holds"
            )]
            self.record_angle.set(self.turned as f32);
        }
    }

    /// The record stays where it is, and turns on from there.
    pub const fn rest(&mut self) {
        self.turned_at = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn halfway() -> Progress {
        Progress {
            position_seconds: 100.0,
            duration_seconds: 200.0,
        }
    }

    #[test]
    fn moves_the_sun_and_the_time_together() {
        // Given a dial over the rim of a wide window
        let mut dial = Dial::default();
        dial.fit(1280.0);

        // When half of a song has been played
        dial.show(halfway());

        // Then the sun is at the top of the rim, and in the middle of the straight line
        assert!(dial.sun_angle.get().abs() < 0.001);
        assert_eq!(dial.sun_shift.get(), [Dial::LINE_LENGTH / 2.0, 0.0]);
        assert_eq!(dial.elapsed.get(), [0.0, 0.5]);
        assert_eq!(&*dial.position.get(), "1:40");
    }

    #[test]
    fn keeps_the_sun_in_place_when_the_window_grows() {
        // Given a song at its start
        let mut dial = Dial::default();
        dial.fit(720.0);

        // When the window becomes wider
        dial.fit(1280.0);

        // Then the sun stands where the longer line starts
        let start = -SeekCurve::over_rim(1280.0).half_angle;
        assert!((dial.sun_angle.get() - start).abs() < 0.001);
    }

    #[test]
    fn turns_the_record_on_from_where_it_stopped() {
        // Given a record that turned for a second and then rested for a minute
        let mut dial = Dial::default();
        for step in 0..=20 {
            dial.turn(f64::from(step) * 0.05);
        }
        dial.rest();
        let before = dial.record_angle.get();

        // When it turns on
        dial.turn(61.0);
        dial.turn(61.05);

        // Then it moved by one short step
        let step = dial.record_angle.get() - before;
        assert!((before.to_degrees() - 1.0).abs() < 0.01);
        assert!((step.to_degrees() - 0.05).abs() < 0.01);
    }
}
