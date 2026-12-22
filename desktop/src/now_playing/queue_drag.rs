//! Changing the order of the queue, by dragging a song or with the keyboard.

use rune::{Live, Phase, ScrollPos, Tx};

use super::reorder::Lift;
use crate::state::State;

/// The song in the listener's hand, and how far the queue is scrolled.
#[derive(Clone, Debug)]
pub struct QueueDrag {
    held: Option<Held>,
    offset: f32,
    /// How far the lifted row is from its place in the list. Moves it without building the
    /// window again.
    pub shift: Live<[f32; 2]>,
}

#[derive(Clone, Debug, PartialEq)]
struct Held {
    track_id: String,
    lift: Lift,
    pointer: f32,
    offset_at_start: f32,
}

impl Default for QueueDrag {
    fn default() -> Self {
        Self {
            held: None,
            offset: 0.0,
            shift: Live::new([0.0, 0.0]),
        }
    }
}

impl QueueDrag {
    pub fn lift(&self) -> Option<Lift> {
        self.held.as_ref().map(|held| held.lift)
    }

    /// Follows the pointer and the list moving under it. Answers whether other rows have to step
    /// aside.
    fn follow(&mut self) -> bool {
        let Some(held) = &mut self.held else {
            return false;
        };
        let before = held.lift.target();
        held.lift.distance = held.pointer + self.offset - held.offset_at_start;
        self.shift.set([0.0, held.lift.distance]);
        held.lift.target() != before
    }
}

impl State {
    /// Hears the pointer that holds the row at `row`; `travel` is how far it has come.
    pub(super) fn drag_song(&mut self, row: usize, (phase, travel): (Phase, f32), tx: &mut Tx) {
        match phase {
            Phase::Down => self.lift_song(row),
            Phase::Move => {
                let drag = &mut self.now_playing.queue_drag;
                if let Some(held) = &mut drag.held {
                    held.pointer = travel;
                }
                if !drag.follow() {
                    tx.live_only();
                }
            }
            Phase::Up => self.put_song_down(tx),
        }
    }

    fn lift_song(&mut self, row: usize) {
        let upcoming = self.playback.player().upcoming();
        let Some(track) = upcoming.get(row) else {
            return;
        };
        let lift = Lift {
            from: row,
            count: upcoming.len(),
            distance: 0.0,
        };
        let held = Held {
            track_id: track.id.clone(),
            lift,
            pointer: 0.0,
            offset_at_start: self.now_playing.queue_drag.offset,
        };
        self.now_playing.queue_drag.shift.set([0.0, 0.0]);
        self.now_playing.queue_drag.held = Some(held);
    }

    fn put_song_down(&mut self, tx: &mut Tx) {
        let Some(held) = self.now_playing.queue_drag.held.take() else {
            return;
        };
        self.now_playing.queue_drag.shift.set([0.0, 0.0]);
        // Every row is already drawn where it ends up.
        tx.instant();
        let target = held.lift.target();
        if target != held.lift.from {
            self.play(|player, _| player.move_upcoming(&held.track_id, target));
        }
    }

    /// Leaves the queue as it was before the drag.
    pub(super) fn cancel_song_drag(&mut self) {
        self.now_playing.queue_drag.held = None;
        self.now_playing.queue_drag.shift.set([0.0, 0.0]);
    }

    /// Moves the song at `row` up or down by whole rows, for the keyboard.
    pub(super) fn move_song(&mut self, row: usize, rows: isize) {
        let upcoming = self.playback.player().upcoming();
        let target = row.saturating_add_signed(rows).min(upcoming.len());
        if let Some(id) = upcoming.get(row).map(|track| track.id.clone()) {
            self.play(|player, _| player.move_upcoming(&id, target));
        }
    }

    pub(super) fn hear_queue_scroll(&mut self, position: ScrollPos, tx: &mut Tx) {
        let drag = &mut self.now_playing.queue_drag;
        drag.offset = position.offset[1];
        if !drag.follow() {
            tx.live_only();
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::{Phase, Tx};

    use crate::now_playing::tests::playing;
    use crate::player::test_support::ids;

    #[test]
    fn moves_a_song_to_where_it_is_let_go() {
        // Given three songs after the one that plays
        let mut bench = playing(&["now", "a", "b", "c"]);
        let mut tx = Tx::default();

        // When the first is dragged down by a row and a bit, and let go
        bench.state.drag_song(0, (Phase::Down, 0.0), &mut tx);
        bench.state.drag_song(0, (Phase::Move, 80.0), &mut tx);
        bench.state.drag_song(0, (Phase::Up, 80.0), &mut tx);

        // Then it plays second
        assert_eq!(
            ids(bench.state.playback.player().upcoming()),
            ["b", "a", "c"]
        );
    }

    #[test]
    fn counts_the_list_moving_under_a_still_pointer() {
        // Given the first song held near the lower edge while the list scrolls
        let mut bench = playing(&["now", "a", "b", "c", "d"]);
        let mut tx = Tx::default();
        bench.state.drag_song(0, (Phase::Down, 0.0), &mut tx);
        bench.state.now_playing.queue_drag.offset = 124.0;

        // When it is let go after two rows went by
        bench.state.now_playing.queue_drag.follow();
        bench.state.drag_song(0, (Phase::Up, 0.0), &mut tx);

        // Then it lands two rows further down
        let upcoming = ids(bench.state.playback.player().upcoming());
        assert_eq!(upcoming, ["b", "c", "a", "d"]);
    }

    #[test]
    fn moves_a_song_with_the_keyboard() {
        // Given three songs after the one that plays
        let mut bench = playing(&["now", "a", "b", "c"]);

        // When the last is moved up, and the first beyond the top
        bench.state.move_song(2, -1);
        bench.state.move_song(0, -1);

        // Then only the last moved
        assert_eq!(
            ids(bench.state.playback.player().upcoming()),
            ["a", "c", "b"]
        );
    }
}
