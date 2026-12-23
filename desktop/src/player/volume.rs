//! How loud the engine plays: the listener's volume, evened out per track, faded for sleep.

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct VolumeLevels {
    /// What the listener chose, from 0 to 1.
    pub user: f32,
    /// The track's loudness normalization gain, when known.
    pub gain_db: Option<f32>,
    pub is_normalizing: bool,
    /// The share of the volume a sleep fade-out leaves, from 1 to 0.
    pub fade: f32,
}

/// The engine volume, from 0 to 1. Gains above 0 dB cannot boost past full volume.
pub fn output_volume(levels: VolumeLevels) -> f32 {
    let normalized = levels
        .gain_db
        .filter(|_| levels.is_normalizing)
        .map_or(1.0, |gain_db| 10_f32.powf(gain_db / 20.0).min(1.0));
    (levels.user * normalized * levels.fade).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FULL: VolumeLevels = VolumeLevels {
        user: 1.0,
        gain_db: None,
        is_normalizing: true,
        fade: 1.0,
    };

    fn assert_close(actual: f32, expected: f32) {
        assert!((actual - expected).abs() < 1e-4, "{actual} vs {expected}");
    }

    #[test]
    fn plays_at_full_volume_when_the_track_has_no_gain() {
        // Given a track without a gain
        let levels = FULL;

        // When the volume is computed
        let volume = output_volume(levels);

        // Then it is full
        assert_close(volume, 1.0);
    }

    #[test]
    fn turns_a_loud_track_down_by_its_gain() {
        // Given a track 6 dB too loud
        let levels = VolumeLevels {
            gain_db: Some(-6.0),
            ..FULL
        };

        // When the volume is computed
        let volume = output_volume(levels);

        // Then it is about half
        assert_close(volume, 0.501_187);
    }

    #[test]
    fn caps_a_quiet_track_at_full_volume() {
        // Given a track that asks for a boost
        let levels = VolumeLevels {
            gain_db: Some(6.0),
            ..FULL
        };

        // When the volume is computed
        let volume = output_volume(levels);

        // Then it does not go past full
        assert_close(volume, 1.0);
    }

    #[test]
    fn ignores_the_gain_when_normalization_is_off() {
        // Given a loud track with normalization off
        let levels = VolumeLevels {
            gain_db: Some(-6.0),
            is_normalizing: false,
            ..FULL
        };

        // When the volume is computed
        let volume = output_volume(levels);

        // Then the gain has no effect
        assert_close(volume, 1.0);
    }

    #[test]
    fn multiplies_the_listeners_volume_the_gain_and_the_sleep_fade() {
        // Given a loud track at half volume, halfway through a sleep fade
        let levels = VolumeLevels {
            user: 0.5,
            gain_db: Some(-20.0),
            is_normalizing: true,
            fade: 0.5,
        };

        // When the volume is computed
        let volume = output_volume(levels);

        // Then all three apply
        assert_close(volume, 0.025);
    }
}
