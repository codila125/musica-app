//! Brings the sound of one track after another to the rate of the sound card.

use super::resampler::Resampler;
use super::units::{Frame, count};

/// Decoded sound, at the rate it was recorded in.
#[derive(Clone, Debug, PartialEq)]
pub struct Chunk {
    pub rate: u32,
    pub frames: Vec<Frame>,
}

/// Tracks that share a rate go through as one piece of sound, so a join between them cannot be
/// heard. A new rate starts a new piece, with its edges on the same frame.
pub struct Converter {
    to: u32,
    current: Option<(u32, Resampler)>,
    /// Frames of the pieces that are complete, and of sound that needed no change.
    settled: u64,
}

impl Converter {
    pub const fn new(to: u32) -> Self {
        Self {
            to,
            current: None,
            settled: 0,
        }
    }

    /// The output frame at which the next chunk will begin.
    pub fn end(&self) -> u64 {
        self.settled
            + self
                .current
                .as_ref()
                .map_or(0, |(_, resampler)| resampler.total())
    }

    pub fn push(&mut self, chunk: &Chunk, output: &mut Vec<Frame>) {
        if self
            .current
            .as_ref()
            .is_some_and(|(rate, _)| *rate != chunk.rate)
        {
            self.finish(output);
        }
        if chunk.rate == self.to {
            self.settled += count(chunk.frames.len());
            output.extend_from_slice(&chunk.frames);
            return;
        }
        let (_, resampler) = self
            .current
            .get_or_insert_with(|| (chunk.rate, Resampler::new(chunk.rate, self.to)));
        resampler.push(&chunk.frames, output);
    }

    /// Lets out everything held back, because nothing follows.
    pub fn finish(&mut self, output: &mut Vec<Frame>) {
        self.settled = self.end();
        if let Some((_, resampler)) = self.current.take() {
            resampler.finish(output);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ramp(rate: u32, frames: u16) -> Chunk {
        let frames = (0..frames)
            .map(|frame| [f32::from(frame) / 10_000.0; 2])
            .collect();
        Chunk { rate, frames }
    }

    #[test]
    fn passes_sound_at_the_same_rate_through_unchanged() {
        // Given sound already at the rate of the sound card
        let chunk = ramp(48_000, 100);
        let mut converter = Converter::new(48_000);

        // When it goes through
        let mut output = Vec::new();
        converter.push(&chunk, &mut output);

        // Then every sample is the one that came in
        assert_eq!(output, chunk.frames);
        assert_eq!(converter.end(), 100);
    }

    #[test]
    fn knows_where_the_next_track_starts_across_rates() {
        // Given a CD track followed by one at 96 kHz
        let mut converter = Converter::new(48_000);
        let mut output = Vec::new();

        // When both go through
        converter.push(&ramp(44_100, 4_410), &mut output);
        let second_start = converter.end();
        converter.push(&ramp(96_000, 9_600), &mut output);
        converter.finish(&mut output);

        // Then the second begins on the frame where the first ends, and no frame is lost
        assert_eq!(second_start, 4_800);
        assert_eq!(converter.end(), 9_600);
        assert_eq!(output.len(), 9_600);
        assert!((output[4_799][0] - 0.441).abs() < 0.001);
        assert!(output[4_800][0].abs() < 0.001);
    }
}
