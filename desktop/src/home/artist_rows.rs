//! Every artist, by name.

use rune::{El, col, el};

use super::song_grid::column_width;
use crate::library::long_list::{arriving, arrows_by_row, long_list};
use crate::library::look::Look;
use crate::library::{ARTIST_ROW_HEIGHT, BrowseRow};
use crate::preferences::LibraryView;
use crate::shell::layout::track_columns;
use crate::shell::route::Route;
use crate::state::State;

const KEY: &str = super::list_key(LibraryView::Artists);

pub fn artist_rows(state: &State, look: &Look) -> El {
    let columns = track_columns(look.width);
    let look_of_rows = look.clone();
    let rows = col()
        .virtual_grid(
            state.home.artists.items().len(),
            (column_width(look.width, columns), ARTIST_ROW_HEIGHT),
            |state: &State, place| {
                let artist = state.home.artists.items().get(place);
                artist.map_or("", |artist| artist.id.as_str()).into()
            },
            move |state: &State, place| {
                let row = artist_row(state, &look_of_rows, place).unwrap_or_else(el);
                arriving(state, &look_of_rows, (KEY, place), row)
            },
        )
        .virtual_grid_cols(columns)
        .on_visible_rows(|state: &mut State, seen| state.load_home_near_end(seen.end));
    let rows = arrows_by_row(rows, columns, |state| {
        let artists = state.home.artists.items().iter();
        artists.map(|artist| artist.id.clone()).collect()
    });
    long_list(look, (KEY, "Artists"), rows)
}

fn artist_row(state: &State, look: &Look, place: usize) -> Option<El> {
    let artist = state.home.artists.items().get(place)?;
    let target = state.target(&artist.id, &artist.name)?;
    let row = BrowseRow {
        title: &artist.name,
        details: "",
        picture: artist.artwork_url.as_deref(),
        route: Route::Artist(target),
        height: ARTIST_ROW_HEIGHT,
    };
    Some(row.show(state, look))
}
