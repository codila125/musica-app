//! Every album, as covers side by side.

use rune::{El, col, el, row};

use crate::library::long_list::{arriving, arrows_by_row, long_list};
use crate::library::look::Look;
use crate::music::AlbumSummary;
use crate::preferences::LibraryView;
use crate::shell::route::Route;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::surface::Availability;
use crate::ui::theme::PAGE_MARGIN;
use crate::ui::words::Lettering;

const KEY: &str = super::list_key(LibraryView::Albums);
const COLUMN_GAP: f32 = 17.0;
const ROW_GAP: f32 = 18.0;
const COVER_RADIUS: f32 = 16.0;
const WORDS_GAP: f32 = 8.0;
/// The two lines below a cover.
const WORDS_HEIGHT: f32 = 48.0;
const TOP_ROOM: f32 = 14.0;
/// How strong each row of an album list that is still loading is.
const LOADING_ROWS: [f32; 3] = [1.0, 0.7, 0.4];

/// How wide a cover is, so that all of them and the gaps fill the page.
fn tile_size(page: f32, columns: usize) -> f32 {
    let columns = u16::try_from(columns).map_or(1.0, f32::from);
    let covers = COLUMN_GAP.mul_add(1.0 - columns, PAGE_MARGIN.mul_add(-2.0, page));
    (covers / columns).floor()
}

pub fn album_tiles(state: &State, look: &Look) -> El {
    let columns = look.class.album_columns();
    let size = tile_size(look.width, columns);
    let look_of_tiles = look.clone();
    let rows = col()
        .gaps(ROW_GAP, COLUMN_GAP)
        .px(PAGE_MARGIN)
        .pt(TOP_ROOM)
        .virtual_grid(
            state.home.albums.items().len(),
            (size, size + WORDS_HEIGHT),
            |state: &State, place| {
                let album = state.home.albums.items().get(place);
                album.map_or("", |album| album.id.as_str()).into()
            },
            move |state: &State, place| {
                let album = state.home.albums.items().get(place);
                let tile =
                    album.map_or_else(el, |album| album_tile(state, &look_of_tiles, (album, size)));
                arriving(state, &look_of_tiles, (KEY, place), tile)
            },
        )
        .virtual_grid_cols(columns)
        .on_visible_rows(|state: &mut State, seen| state.load_home_near_end(seen.end));
    let rows = arrows_by_row(rows, columns, |state| {
        let albums = state.home.albums.items().iter();
        albums.map(|album| album.id.clone()).collect()
    });
    long_list(look, (KEY, "Albums"), rows)
}

fn album_tile(state: &State, look: &Look, (album, size): (&AlbumSummary, f32)) -> El {
    let theme = &look.theme;
    let cover = look.cover(state, album.artwork_url.as_deref(), size);
    let year = album.year.map(|year| year.to_string());
    let details = [album.artist.clone(), year];
    let details = details
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" · ");
    let query = state.library.search.query();
    let tile = col()
        .size(size, size + WORDS_HEIGHT)
        .child(theme.rounded_artwork(cover.as_ref(), (size, COVER_RADIUS)))
        .child(
            theme
                .highlighted(&album.name, query, (Lettering::Name, Ink::Text))
                .w_full()
                .mt(WORDS_GAP),
        )
        .child(
            theme
                .words(details, Lettering::Small, Ink::TextSecondary)
                .w_full(),
        );
    let target = state.target(&album.id, &album.name);
    theme
        .pressable(tile, Availability::Ready, move |state: &mut State, _| {
            if let Some(target) = target.clone() {
                state.open_page(Route::Album(target));
            }
        })
        .label(&album.name)
}

/// Covers of a list that is still loading.
pub fn loading_tiles(look: &Look) -> El {
    let columns = look.class.album_columns();
    let size = tile_size(look.width, columns);
    let rows = LOADING_ROWS.iter().map(|strength| {
        let tile = || {
            look.theme
                .surface(Material::Raised, COVER_RADIUS)
                .size(size, size)
        };
        row()
            .h(size + WORDS_HEIGHT)
            .gap(COLUMN_GAP)
            .layer_opacity(*strength)
            .children((0..columns).map(|_| tile()))
    });
    col()
        .w_full()
        .gap(ROW_GAP)
        .px(PAGE_MARGIN)
        .pt(TOP_ROOM)
        .children(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fills_the_page_with_covers() {
        // Given a page with room for four covers
        let (page, columns) = (1160.0, 4_u8);

        // When the covers are measured
        let size = tile_size(page, usize::from(columns));

        // Then they, the gaps and the margins fill it but for a few points
        let used = 4.0_f32.mul_add(size, 3.0 * COLUMN_GAP) + 2.0 * PAGE_MARGIN;
        assert!((0.0..4.0).contains(&(page - used)));
    }
}
