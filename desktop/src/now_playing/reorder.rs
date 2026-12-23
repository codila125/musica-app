//! Where a song lands in the queue while it is being dragged.

pub const QUEUE_ROW_HEIGHT: f32 = 62.0;

/// A song lifted out of its place in the queue.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Lift {
    pub from: usize,
    /// How many songs the queue holds.
    pub count: usize,
    /// How far the row has moved, in the list's own points.
    pub distance: f32,
}

impl Lift {
    /// The place the song would take if it were let go of now.
    pub fn target(self) -> usize {
        #[expect(
            clippy::cast_possible_truncation,
            reason = "a drag crosses far fewer rows than an isize counts"
        )]
        let rows = (self.distance / QUEUE_ROW_HEIGHT).round() as isize;
        let last = self.count.saturating_sub(1);
        self.from.saturating_add_signed(rows).min(last)
    }

    /// Rows the song has passed step into the gap it left.
    pub fn shift_of(self, row: usize) -> f32 {
        let target = self.target();
        if row > self.from && row <= target {
            -QUEUE_ROW_HEIGHT
        } else if row < self.from && row >= target {
            QUEUE_ROW_HEIGHT
        } else {
            0.0
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn lifted(from: usize, distance: f32) -> Lift {
        Lift {
            from,
            count: 5,
            distance,
        }
    }

    #[test]
    fn lands_on_the_nearest_place() {
        // Given a song lifted from the second of five places
        let distances = [20.0, 40.0, -40.0, 130.0];

        // When it is dragged a little, just over half a row, up, and two rows down
        let places = distances.map(|distance| lifted(1, distance).target());

        // Then it lands where it covers most
        assert_eq!(places, [1, 2, 0, 3]);
    }

    #[test]
    fn stays_inside_the_queue() {
        // Given a song in the middle of the queue
        let distances = [-4000.0, 4000.0];

        // When it is dragged far beyond either end
        let places = distances.map(|distance| lifted(2, distance).target());

        // Then it lands at that end
        assert_eq!(places, [0, 4]);
    }

    #[test]
    fn makes_the_rows_it_passed_step_aside() {
        // Given a song dragged from the second to the fourth place
        let lift = lifted(1, QUEUE_ROW_HEIGHT * 2.0);

        // When every row is asked how far it steps
        let shifts = [0, 1, 2, 3, 4].map(|row| lift.shift_of(row));

        // Then the two in between move up by one row
        assert_eq!(
            shifts,
            [0.0, 0.0, -QUEUE_ROW_HEIGHT, -QUEUE_ROW_HEIGHT, 0.0]
        );
    }
}
