//! Changes the sample rate of stereo sound, to the exact frame.
//!
//! Every output frame is a weighted sum of the input around its moment (a windowed sinc). The
//! filter needs sound from before the start and after the end. Silence there would dent the first
//! and last samples, and that is heard as a tick where two tracks meet, so the curve is mirrored.

use std::f64::consts::PI;

use super::units::{Frame, count, index, sample};

/// Input frames looked at on each side when the rate goes up; more when it goes down.
const REACH: f64 = 32.0;
/// Leaves room for the filter to fall off below the highest frequency that fits.
const CUTOFF: f64 = 0.95;
/// Shape of the window: about 90 dB of silence where nothing should be heard.
const WINDOW_SHAPE: f64 = 9.0;
/// Enough positions between two frames for every common pair of rates to be exact.
const MOST_PHASES: u64 = 1024;

pub struct Resampler {
    /// Output frame `n` lies at input position `n * step / scale`.
    step: u64,
    scale: u64,
    reach: usize,
    phases: u64,
    /// `phases` rows of `2 * reach` weights.
    weights: Vec<f32>,
    /// Input still needed, starting `reach - 1` frames before the next output's position.
    input: Vec<Frame>,
    /// How many frames of `input` were dropped so far; the mirrored start counts too.
    dropped: u64,
    received: u64,
    produced: u64,
}

impl Resampler {
    pub fn new(from: u32, to: u32) -> Self {
        let (from, to) = (u64::from(from.max(1)), u64::from(to.max(1)));
        let divisor = greatest_common_divisor(from, to);
        let (step, scale) = (from / divisor, to / divisor);
        let narrowing = (to as f64 / from as f64).min(1.0);
        let reach = index(super::units::frames_in((REACH / narrowing).ceil(), 1));
        let phases = scale.min(MOST_PHASES);
        Self {
            step,
            scale,
            reach,
            phases,
            weights: weights(phases, reach, narrowing * CUTOFF),
            input: Vec::new(),
            dropped: 0,
            received: 0,
            produced: 0,
        }
    }

    /// How many frames everything received so far turns into, including those still held back.
    pub const fn total(&self) -> u64 {
        (self.received * self.scale).div_ceil(self.step)
    }

    pub fn push(&mut self, frames: &[Frame], output: &mut Vec<Frame>) {
        let had_start = self.received > count(self.reach);
        self.received += count(frames.len());
        self.input.extend_from_slice(frames);
        if self.received <= count(self.reach) {
            return;
        }
        if !had_start {
            self.mirror_start();
        }
        self.produce(output);
    }

    /// Lets out what was held back for frames that will not come.
    pub fn finish(mut self, output: &mut Vec<Frame>) {
        let Some(&last) = self.input.last() else {
            return;
        };
        if self.received <= count(self.reach) {
            self.mirror_start();
        }
        let mirrored: Vec<Frame> = (1..=self.reach)
            .map(|distance| mirror(last, self.input.iter().rev().nth(distance)))
            .collect();
        self.input.extend(mirrored);
        self.produce(output);
    }

    fn mirror_start(&mut self) {
        let Some(&first) = self.input.first() else {
            return;
        };
        let start: Vec<Frame> = (1..=self.reach)
            .rev()
            .map(|distance| mirror(first, self.input.get(distance)))
            .collect();
        self.input.splice(0..0, start);
    }

    fn produce(&mut self, output: &mut Vec<Frame>) {
        let span = 2 * self.reach;
        while self.produced < self.total() {
            let position = self.produced * self.step;
            // The mirrored start puts input frame 0 at `reach`, and the window begins before it.
            let start = index(position / self.scale + 1 - self.dropped);
            let phase = index((position % self.scale) * self.phases / self.scale);
            let (Some(window), Some(weights)) = (
                self.input.get(start..start + span),
                self.weights.get(phase * span..(phase + 1) * span),
            ) else {
                break;
            };
            output.push(weigh(window, weights));
            self.produced += 1;
        }
        let used = (self.produced * self.step / self.scale + 1).saturating_sub(self.dropped);
        let used = index(used).min(self.input.len());
        self.input.drain(..used);
        self.dropped += count(used);
    }
}

fn weigh(window: &[Frame], weights: &[f32]) -> Frame {
    window
        .iter()
        .zip(weights)
        .fold([0.0, 0.0], |[left, right], (frame, weight)| {
            [
                frame[0].mul_add(*weight, left),
                frame[1].mul_add(*weight, right),
            ]
        })
}

/// Continues a curve past its edge by turning it around that edge, so it stays smooth there.
fn mirror(edge: Frame, inside: Option<&Frame>) -> Frame {
    let inside = inside.copied().unwrap_or(edge);
    [
        2.0f32.mul_add(edge[0], -inside[0]),
        2.0f32.mul_add(edge[1], -inside[1]),
    ]
}

const fn greatest_common_divisor(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

fn weights(phases: u64, reach: usize, cutoff: f64) -> Vec<f32> {
    let half = count(reach) as f64;
    let mut table = Vec::with_capacity(index(phases) * reach * 2);
    for phase in 0..phases {
        let shift = phase as f64 / phases as f64;
        let row: Vec<f64> = (0..2 * reach)
            .map(|place| weight(count(place) as f64 - (half - 1.0) - shift, half, cutoff))
            .collect();
        // Every row adds up to one, so a steady level stays exactly where it was.
        let sum: f64 = row.iter().sum();
        table.extend(row.iter().map(|weight| sample(weight / sum)));
    }
    table
}

fn weight(distance: f64, half: f64, cutoff: f64) -> f64 {
    let angle = PI * distance * cutoff;
    let sinc = if angle.abs() < 1e-9 {
        1.0
    } else {
        angle.sin() / angle
    };
    let inside = (distance / half).mul_add(-(distance / half), 1.0).max(0.0);
    sinc * bessel(WINDOW_SHAPE * inside.sqrt()) / bessel(WINDOW_SHAPE)
}

/// The zeroth modified Bessel function, which the Kaiser window is made of.
fn bessel(value: f64) -> f64 {
    let quarter = value * value / 4.0;
    let mut term = 1.0;
    let mut sum = 1.0;
    for step in 1..40u32 {
        term *= quarter / f64::from(step).powi(2);
        sum += term;
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(rate: u32, frequency: f64, frames: u32) -> Vec<Frame> {
        (0..frames)
            .map(|frame| {
                let angle = 2.0 * PI * frequency * f64::from(frame) / f64::from(rate);
                [sample(angle.sin() * 0.5), sample(angle.cos() * 0.5)]
            })
            .collect()
    }

    fn resample(input: &[Frame], rates: (u32, u32), chunk: usize) -> Vec<Frame> {
        let mut resampler = Resampler::new(rates.0, rates.1);
        let mut output = Vec::new();
        for frames in input.chunks(chunk) {
            resampler.push(frames, &mut output);
        }
        resampler.finish(&mut output);
        output
    }

    fn largest_difference(actual: &[Frame], expected: &[Frame]) -> f32 {
        actual
            .iter()
            .zip(expected)
            .flat_map(|(a, b)| [(a[0] - b[0]).abs(), (a[1] - b[1]).abs()])
            .fold(0.0, f32::max)
    }

    #[test]
    fn keeps_a_tone_exact_from_the_first_frame_to_the_last() {
        // Given one second of a tone at the rate of a CD
        let input = tone(44_100, 440.0, 44_100);

        // When it is played by a 48 kHz sound card, in uneven pieces
        let output = resample(&input, (44_100, 48_000), 1_013);

        // Then it lasts exactly one second and follows the same curve, edges included
        assert_eq!(output.len(), 48_000);
        let difference = largest_difference(&output, &tone(48_000, 440.0, 48_000));
        assert!(difference < 0.001, "off by {difference}");
    }

    #[test]
    fn gives_the_same_result_for_any_piece_size() {
        // Given a tone
        let input = tone(96_000, 1_000.0, 9_600);

        // When it arrives in one piece, or frame by frame
        let whole = resample(&input, (96_000, 44_100), 9_600);
        let pieces = resample(&input, (96_000, 44_100), 1);

        // Then nothing differs
        assert_eq!(whole.len(), 4_410);
        assert_eq!(whole, pieces);
    }

    #[test]
    fn removes_what_the_lower_rate_cannot_hold() {
        // Given a tone far above what 44.1 kHz can carry
        let input = tone(96_000, 30_000.0, 9_600);

        // When the rate goes down
        let output = resample(&input, (96_000, 44_100), 480);

        // Then it is silent instead of folding back as a false tone
        let middle = &output[200..output.len() - 200];
        let loudest = largest_difference(middle, &vec![[0.0, 0.0]; middle.len()]);
        assert!(loudest < 0.001, "still at {loudest}");
    }

    #[test]
    fn plays_less_sound_than_the_filter_is_long() {
        // Given three frames
        let input = [[0.5, 0.5]; 3];

        // When they are resampled
        let output = resample(&input, (44_100, 88_200), 3);

        // Then they come out at the same level, twice as many
        assert_eq!(output.len(), 6);
        assert!(largest_difference(&output, &[[0.5, 0.5]; 6]) < 0.001);
    }
}
