//! Folds any number of channels down to two.

use super::units::Frame;

/// How much of one channel each ear hears: left, then right.
type Gains = [f32; 2];

const SOFTER: f32 = std::f32::consts::FRAC_1_SQRT_2;
const LEFT: Gains = [1.0, 0.0];
const RIGHT: Gains = [0.0, 1.0];
const CENTRE: Gains = [SOFTER, SOFTER];
/// Left out, as every stereo mix-down does: small speakers distort.
const BASS: Gains = [0.0, 0.0];
const SIDE_LEFT: Gains = [SOFTER, 0.0];
const SIDE_RIGHT: Gains = [0.0, SOFTER];

/// Turns interleaved samples into stereo frames.
pub fn to_stereo(samples: &[f32], channels: usize) -> Vec<Frame> {
    match channels {
        0 => Vec::new(),
        1 => samples.iter().map(|&sample| [sample, sample]).collect(),
        2 => samples.as_chunks::<2>().0.to_vec(),
        _ => {
            let layout = layout(channels);
            samples
                .chunks_exact(channels)
                .map(|frame| fold(frame, layout))
                .collect()
        }
    }
}

/// The usual order of the channels of a surround recording.
const fn layout(channels: usize) -> &'static [Gains] {
    match channels {
        3 => &[LEFT, RIGHT, CENTRE],
        4 => &[LEFT, RIGHT, SIDE_LEFT, SIDE_RIGHT],
        5 => &[LEFT, RIGHT, CENTRE, SIDE_LEFT, SIDE_RIGHT],
        6 => &[LEFT, RIGHT, CENTRE, BASS, SIDE_LEFT, SIDE_RIGHT],
        7 => &[LEFT, RIGHT, CENTRE, BASS, CENTRE, SIDE_LEFT, SIDE_RIGHT],
        _ => &[
            LEFT, RIGHT, CENTRE, BASS, SIDE_LEFT, SIDE_RIGHT, SIDE_LEFT, SIDE_RIGHT,
        ],
    }
}

fn fold(channels: &[f32], layout: &[Gains]) -> Frame {
    let mut mix = [0.0, 0.0];
    let mut weight = 0.0;
    for (sample, [left, right]) in channels.iter().zip(layout) {
        mix = [mix[0] + sample * left, mix[1] + sample * right];
        weight += left;
    }
    mix.map(|ear| ear / weight)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plays_one_channel_on_both_sides() {
        // Given a mono recording
        let samples = [0.25, -0.5];

        // When it becomes stereo
        let frames = to_stereo(&samples, 1);

        // Then both ears hear it
        assert_eq!(frames, vec![[0.25, 0.25], [-0.5, -0.5]]);
    }

    #[test]
    fn leaves_stereo_untouched() {
        // Given a stereo recording
        let samples = [0.1, 0.2, 0.3, 0.4];

        // When it becomes stereo
        let frames = to_stereo(&samples, 2);

        // Then no sample changes
        assert_eq!(frames, vec![[0.1, 0.2], [0.3, 0.4]]);
    }

    #[test]
    fn keeps_surround_sides_apart_without_clipping() {
        // Given a loud 5.1 frame, and a quad frame with sound only at the back left
        let loud = [1.0; 6];
        let back_left = [0.0, 0.0, 1.0, 0.0];

        // When they are folded down
        let loud = to_stereo(&loud, 6);
        let quiet = to_stereo(&back_left, 4);

        // Then nothing clips and the back left stays on the left
        assert!(
            loud.iter()
                .flatten()
                .all(|sample| *sample > 0.5 && *sample <= 1.0)
        );
        assert!(
            quiet
                .iter()
                .all(|[left, right]| *left > 0.2 && *right == 0.0)
        );
    }
}
