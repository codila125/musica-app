//! How the rim of a record curves when only its edge can be seen.

/// The rim's radius for every unit of length it spans.
const RIM_RADIUS_RATIO: f32 = 1.362;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RimPoint {
    /// Sideways distance from the top of the curve.
    pub offset: f32,
    /// How far the rim has fallen away from the top of the curve.
    pub drop: f32,
    /// Radians from the top of the curve.
    pub angle: f32,
}

pub fn rim_radius(span: f32) -> f32 {
    span * RIM_RADIUS_RATIO
}

/// The point on a circle at `angle` radians from its top.
pub fn rim_point_at(angle: f32, radius: f32) -> RimPoint {
    RimPoint {
        offset: angle.sin() * radius,
        drop: angle.cos().mul_add(-radius, radius),
        angle,
    }
}

pub fn rim_angle_for(offset: f32, radius: f32) -> f32 {
    (offset / radius).clamp(-1.0, 1.0).asin()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_its_curve_at_any_size() {
        // Given a small and a large span
        let spans = [400.0, 800.0];

        // When the radius is worked out for both
        let radii = spans.map(rim_radius);

        // Then the curve keeps its shape
        assert!((radii[1] - radii[0] * 2.0).abs() < 0.01);
    }

    #[test]
    fn is_the_top_of_the_curve_straight_up() {
        // Given a rim
        let radius = 500.0;

        // When the point straight up is asked for
        let point = rim_point_at(0.0, radius);

        // Then it sits at the top
        let top = RimPoint {
            offset: 0.0,
            drop: 0.0,
            angle: 0.0,
        };
        assert_eq!(point, top);
    }

    #[test]
    fn falls_away_towards_the_edges() {
        // Given a point off to one side
        let angle = rim_angle_for(150.0, 500.0);

        // When its position is worked out
        let point = rim_point_at(angle, 500.0);

        // Then it keeps its sideways distance and drops below the top
        assert!((point.offset - 150.0).abs() < 0.01);
        assert!(point.drop > 20.0);
    }

    #[test]
    fn stops_at_the_side_of_the_record() {
        // Given a point further out than the record reaches
        let offset = 900.0;

        // When its angle is worked out
        let angle = rim_angle_for(offset, 500.0);

        // Then it is the outermost point
        assert!((angle - std::f32::consts::FRAC_PI_2).abs() < 0.001);
    }
}
