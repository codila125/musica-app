//! The player that stays open at the right of wide windows.

use std::sync::Arc;
use std::time::Duration;

use rune::{El, GrowthSpec, ScrollSpec, Transition, col, el};

use super::controls::{self, ControlSizes};
use super::pills::{self, PillRoom};
use super::pulse::Berth;
use super::queue_panel::key_of;
use super::queue_song::{self, RowLook};
use super::{COVER_FLIGHT, Look, seek_view, song_title, volume};
use crate::music::Track;
use crate::shell::layout::PLAYER_PANEL_GAP;
use crate::state::State;
use crate::ui::motion::arrive;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::record::LABEL_RATIO;
use crate::ui::surface::Availability;
use crate::ui::theme::CARD_RADIUS;
use crate::ui::words::Lettering;

const RADIUS: f32 = 30.0;
const PADDING: f32 = 22.0;
const LARGEST_RECORD: f32 = 252.0;
const SMALLEST_RECORD: f32 = 140.0;
/// Everything between the record and the queue.
const CONTROLS_HEIGHT: f32 = 339.0;
const QUEUE_HEADING: f32 = 50.0;
const QUEUE_ROW: f32 = 54.0;
const QUEUE_COVER: f32 = 40.0;
const LEAVE: Duration = Duration::from_millis(320);
const RETURN: Duration = Duration::from_millis(640);

/// How the panel uses its height.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Room {
    record: f32,
    has_queue: bool,
}

impl Room {
    fn of_window(height: f32) -> Self {
        let inside = PLAYER_PANEL_GAP.mul_add(-2.0, height);
        let record =
            (inside - CONTROLS_HEIGHT - PADDING * 2.0).clamp(SMALLEST_RECORD, LARGEST_RECORD);
        let left = inside - PADDING - record - CONTROLS_HEIGHT;
        Self {
            record,
            has_queue: left >= QUEUE_HEADING + QUEUE_ROW,
        }
    }
}

pub fn show(state: &State, look: Look<'_>, track: &Arc<Track>) -> El {
    let theme = look.theme;
    let room = Room::of_window(look.window.1);
    let has_queue = room.has_queue && !state.playback.player().upcoming().is_empty();
    let content = col()
        .w_full()
        .h_full()
        .px(PADDING)
        .pt(PADDING)
        .child(record(state, look, (track, room.record)))
        .child(col().w_full().mt(18.0).child(song_title::show(
            state,
            look,
            (track, Lettering::SheetTitle),
        )))
        .child(seek_view::straight(state, look).mt(12.0))
        .child(controls::show(state, look, ControlSizes::PANEL).mt(12.0))
        .child(
            col()
                .w_full()
                .mt(16.0)
                .child(pills::show(state, look, (track, PillRoom::Tight))),
        )
        .child(col().w_full().mt(6.0).child(volume::show(state, look)))
        .children(has_queue.then(|| next_up(state, look)));
    theme
        .surface(Material::Surface, RADIUS)
        .key("player panel")
        .role("region")
        .label("Now playing")
        .w_full()
        .h_full()
        .child(content)
        .transition(Transition::opacity())
        .transition_motion(
            theme.motion.or_fade(arrive(RETURN)),
            theme.motion.or_fade(arrive(LEAVE)),
        )
        .on_layout_tx(|state: &mut State, _, tx| state.moor(Berth::Panel, tx))
}

/// The turning record with the cover as its label. Pressing it opens the player.
fn record(state: &State, look: Look<'_>, (track, size): (&Track, f32)) -> El {
    let theme = look.theme;
    let label_size = size * LABEL_RATIO;
    let picture = state.cover_of(track, label_size, look.scale);
    let shown = picture.filter(|picture| picture.size() != (0, 0));
    let label = theme
        .record_label(label_size, shown.as_ref())
        .matched(COVER_FLIGHT);
    let record = theme.motion.turn(
        theme.record_around(size, label),
        &state.now_playing.dial.record_angle,
    );
    let button = theme
        .pressable(
            el().size(size, size).radius(size / 2.0).child(record),
            Availability::Ready,
            |state: &mut State, tx| state.open_player(None, tx),
        )
        .key("Open player")
        .label("Open player")
        .help("Open player");
    col().w_full().items_center().child(button)
}

fn next_up(state: &State, look: Look<'_>) -> El {
    let rows = RowLook::from(look);
    let count = state.playback.player().upcoming().len();
    let list = col()
        .key("next up")
        .w_full()
        .grow(1.0)
        .shrink()
        .min_h(0.0)
        .scroll(ScrollSpec::default())
        .child(col().w_full().growth(GrowthSpec::default()).virtual_rows(
            count,
            QUEUE_ROW,
            key_of,
            move |state, index| next_song(state, &rows, index),
        ));
    let heading = look
        .theme
        .words("Next up", Lettering::Section, Ink::Text)
        .role("heading");
    col()
        .w_full()
        .grow(1.0)
        .shrink()
        .min_h(0.0)
        .mt(12.0)
        .gap(6.0)
        .child(heading)
        .child(list)
}

fn next_song(state: &State, look: &RowLook, index: usize) -> El {
    let Some(track) = state.playback.player().upcoming().get(index) else {
        return el();
    };
    let label = format!("Play {}", track.title);
    let chosen = Arc::clone(track);
    let row = el()
        .w_full()
        .h(QUEUE_ROW)
        .radius(CARD_RADIUS)
        .child(queue_song::show(state, look, (track, QUEUE_COVER)));
    look.theme
        .pressable(row, Availability::Ready, move |state: &mut State, _| {
            state.play_from_queue(&chosen);
        })
        .label(label)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_the_queue_the_room_a_tall_window_has_left() {
        // Given a tall window, a middling one and the smallest
        let heights = [820.0, 700.0, 560.0];

        // When the panel shares out its height
        let rooms = heights.map(Room::of_window);

        // Then the queue goes first, and only then the record gets smaller
        assert_eq!(rooms.map(|room| room.has_queue), [true, false, false]);
        assert_eq!(rooms[1].record.to_bits(), LARGEST_RECORD.to_bits());
        assert!(rooms[2].record < LARGEST_RECORD);
    }
}
