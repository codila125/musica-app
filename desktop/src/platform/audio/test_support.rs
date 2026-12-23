//! Sound that tests can recognise: one tone, cut anywhere and still in step.

use std::f64::consts::PI;
use std::ops::Range;

use super::units::{Frame, sample};

const FREQUENCY: f64 = 441.0;

/// Frames of a 441 Hz tone at half volume, counted from the start of the tone.
pub fn tone(rate: u32, range: Range<u32>) -> Vec<Frame> {
    range
        .map(|frame| {
            let angle = 2.0 * PI * FREQUENCY * f64::from(frame) / f64::from(rate);
            [sample(angle.sin() * 0.5); 2]
        })
        .collect()
}

/// The largest distance between `frames` and the tone from frame `start` on.
pub fn tone_error(frames: &[Frame], rate: u32, start: u32) -> f32 {
    let end = start + u32::try_from(frames.len()).unwrap();
    tone(rate, start..end)
        .iter()
        .zip(frames)
        .map(|(expected, actual)| {
            (expected[0] - actual[0])
                .abs()
                .max((expected[1] - actual[1]).abs())
        })
        .fold(0.0, f32::max)
}

/// How many frames `frames` are ahead of or behind the tone from frame `start` on. Encoders change
/// every level a little, so this looks for the place where the tone fits best.
pub fn shift(frames: &[Frame], rate: u32, start: u32) -> i32 {
    let end = start + u32::try_from(frames.len()).unwrap();
    let error = |shift: i32| -> f32 {
        let moved = |frame: u32| frame.saturating_add_signed(shift);
        tone(rate, moved(start)..moved(end))
            .iter()
            .zip(frames)
            .map(|(expected, actual)| (expected[0] - actual[0]).powi(2))
            .sum()
    };
    (-20..=20)
        .min_by(|a, b| error(*a).total_cmp(&error(*b)))
        .unwrap()
}

/// A mono 16-bit WAV file with part of the tone.
pub fn wav(rate: u32, range: Range<u32>) -> Vec<u8> {
    let sound: Vec<u8> = tone(rate, range)
        .iter()
        .flat_map(|frame| to_bytes(frame[0]))
        .collect();
    let length = u32::try_from(sound.len()).unwrap();
    let mut file = Vec::new();
    file.extend(b"RIFF");
    file.extend((36 + length).to_le_bytes());
    file.extend(b"WAVEfmt ");
    file.extend(16u32.to_le_bytes());
    file.extend([1, 0, 1, 0]);
    file.extend(rate.to_le_bytes());
    file.extend((rate * 2).to_le_bytes());
    file.extend([2, 0, 16, 0]);
    file.extend(b"data");
    file.extend(length.to_le_bytes());
    file.extend(sound);
    file
}

#[expect(
    clippy::cast_possible_truncation,
    reason = "the tone stays within 16 bits"
)]
fn to_bytes(level: f32) -> [u8; 2] {
    ((level * 32_768.0).round() as i16).to_le_bytes()
}

/// A file from `tests-assets/`. Those called `half-b` hold the second part of one second of the
/// tone: from frame 22,000 at 44.1 kHz, or frame 24,010 at 48 kHz for Opus.
pub fn asset(name: &str) -> Vec<u8> {
    let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests-assets");
    std::fs::read(folder.join(name)).unwrap()
}
