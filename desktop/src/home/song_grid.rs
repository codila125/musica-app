//! Every song, in two columns when there is room. Home and the saved songs share it.

use rune::{El, col, el};

use crate::library::long_list::{arriving, arrows_by_row, long_list};
use crate::library::look::Look;
use crate::library::song_queue::SongReference;
use crate::library::song_row::{RowStart, SONG_ROW_HEIGHT, SongRow, row_key};
use crate::player::QueueOrigin;
use crate::shell::layout::track_columns;
use crate::state::State;

/// `footer` follows the last song. `near_end` hears which song is last in sight, and answers
/// whether it changed anything.
pub fn song_grid(
    state: &State,
    look: &Look,
    (key, origin): (&'static str, &QueueOrigin),
    near_end: fn(&mut State, usize) -> bool,
) -> El {
    let count = state.songs_of(origin).len();
    let columns = track_columns(look.width);
    let (named, built) = (origin.clone(), origin.clone());
    let look_of_rows = look.clone();
    let rows = col()
        .virtual_grid(
            count,
            (column_width(look.width, columns), SONG_ROW_HEIGHT),
            move |state: &State, place| {
                let track = state.songs_of(&named).get(place);
                track.map_or_else(String::new, row_key).into()
            },
            move |state: &State, place| {
                let track = state.songs_of(&built).get(place);
                track.map_or_else(el, |track| {
                    let row = SongRow {
                        track,
                        song: SongReference::new(&built, track),
                        start: RowStart::Cover,
                    };
                    let row = row.show(state, &look_of_rows);
                    arriving(state, &look_of_rows, (key, place), row)
                })
            },
        )
        .virtual_grid_cols(columns)
        .on_visible_rows(move |state: &mut State, seen| near_end(state, seen.end));
    let listed = origin.clone();
    let rows = arrows_by_row(rows, columns, move |state| {
        state.songs_of(&listed).iter().map(row_key).collect()
    });
    long_list(look, (key, "Songs"), rows)
}

/// The width of a column, for entries that stand edge to edge.
pub fn column_width(page: f32, columns: usize) -> f32 {
    let columns = u16::try_from(columns).map_or(1.0, f32::from);
    (page / columns).floor()
}
