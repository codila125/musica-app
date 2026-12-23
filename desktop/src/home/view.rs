//! How Home looks.

use rune::{El, col, el, row};

use super::album_tiles::{album_tiles, loading_tiles};
use super::artist_rows::artist_rows;
use super::song_grid::song_grid;
use super::texts::{failure, nothing_here, placeholder};
use super::view_words::{view_chips, view_words};
use super::{can_sort, list_key};
use crate::library::look::Look;
use crate::library::search::Search;
use crate::music::SourceKind;
use crate::player::QueueOrigin;
use crate::preferences::LibraryView;
use crate::shell::navigation::SearchBar;
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::state::paged_list::Loading;
use crate::ui::button::{Button, ButtonLook, ButtonSize, IconButton};
use crate::ui::field::SearchField;
use crate::ui::header::TITLE_HEADER_HEIGHT;
use crate::ui::message::{MessagePage, Mood};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;
use crate::ui::theme::{PAGE_MARGIN, TIGHT_GAP};
use crate::ui::words::Lettering;

const ACTIONS_HEIGHT: f32 = 56.0;
const SEARCH_GLYPH_SIZE: f32 = 27.0;
const ECLIPSE_SIZE: f32 = 190.0;
const END_HEIGHT: f32 = 60.0;

pub fn show(state: &State, look: &Look) -> El {
    let Some(source) = state.sources.active_kind() else {
        return if state.sources.is_settled() {
            first_run(look)
        } else {
            el().w_full().h_full()
        };
    };
    let view = state.preferences.library_view;
    let is_searching = state.navigation.search() == SearchBar::Open;
    let is_bare_songs = view == LibraryView::Tracks && !is_searching;
    if is_bare_songs
        && state.home.songs().is_empty()
        && matches!(state.home_loading(), Loading::Failed(_))
    {
        return failed_page(look, source);
    }
    let actions = is_bare_songs.then(|| song_actions(state, look, source));
    col()
        .w_full()
        .h_full()
        .child(header(state, look, view))
        .children(is_searching.then(|| view_chips(&look.theme, view)))
        .children(actions)
        .child(body(state, look, source))
        .children(end(state, look))
}

/// Before there is any music.
fn first_run(look: &Look) -> El {
    let page = MessagePage {
        title: "Bring your music",
        message: "Play songs from this computer, or stream from your own Jellyfin or Subsonic \
                  server.",
        mood: Mood::Beginning,
    };
    let add = Button::primary("Add music source").show(&look.theme, |state: &mut State, _| {
        state.select_tab(Tab::Settings);
    });
    page.show(&look.theme, look.width, Some(add))
}

fn try_again(look: &Look) -> El {
    Button::primary("Try again").show(&look.theme, |state: &mut State, _| state.retry_home())
}

fn failed_page(look: &Look, source: SourceKind) -> El {
    let (title, message) = failure(Some(source));
    let page = MessagePage {
        title,
        message,
        mood: Mood::Failure,
    };
    page.show(&look.theme, look.width, Some(try_again(look)))
}

fn header(state: &State, look: &Look, view: LibraryView) -> El {
    if state.navigation.search() == SearchBar::Open {
        let field = SearchField {
            query: state.library.search.edit(),
            placeholder: placeholder(view),
        };
        return field.show(&look.theme, &Search::ACTIONS);
    }
    let search = IconButton::new(Glyph::Search, "Search")
        .glyph_size(SEARCH_GLYPH_SIZE)
        .show(&look.theme, |state: &mut State, tx| state.open_search(tx));
    row()
        .w_full()
        .h(TITLE_HEADER_HEIGHT)
        .items_center()
        .justify_between()
        .pl(PAGE_MARGIN)
        .pr(TIGHT_GAP)
        .child(view_words(&look.theme, view))
        .child(search)
}

fn song_actions(state: &State, look: &Look, source: SourceKind) -> El {
    let theme = &look.theme;
    let sort = if can_sort(source) {
        state.sort_button(theme)
    } else {
        el()
    };
    let availability = if state.library.random.is_loading() {
        Availability::Busy
    } else if state.home.songs().is_empty() {
        Availability::Disabled
    } else {
        Availability::Ready
    };
    let shuffle =
        Button::shuffle()
            .availability(availability)
            .show(theme, move |state: &mut State, tx| {
                state.press_shuffle(&QueueOrigin::Songs(source), tx);
            });
    row()
        .w_full()
        .h(ACTIONS_HEIGHT)
        .items_center()
        .justify_between()
        .px(PAGE_MARGIN)
        .child(sort)
        .child(shuffle)
}

fn body(state: &State, look: &Look, source: SourceKind) -> El {
    let view = state.preferences.library_view;
    if state.is_home_bare() {
        return instead_of_list(state, look, source);
    }
    match view {
        LibraryView::Tracks => song_grid(
            state,
            look,
            (list_key(view), &QueueOrigin::Songs(source)),
            State::load_home_near_end,
        ),
        LibraryView::Albums => album_tiles(state, look),
        LibraryView::Artists => artist_rows(state, look),
    }
}

/// The list is loading, did not load, or is empty.
fn instead_of_list(state: &State, look: &Look, source: SourceKind) -> El {
    let theme = &look.theme;
    let view = state.preferences.library_view;
    let content = match state.home_loading() {
        Loading::First | Loading::More if view == LibraryView::Albums => loading_tiles(look),
        Loading::First | Loading::More => theme.loading_rows(),
        Loading::Failed(_) => {
            let (title, message) = failure(Some(source));
            let is_searching = state.navigation.search() == SearchBar::Open;
            col()
                .w_full()
                .items_center()
                .child(theme.list_message(title, message))
                .child(try_again(look))
                .children(
                    (!is_searching)
                        .then(|| theme.eclipse(ECLIPSE_SIZE, None).mt(ACTIONS_HEIGHT / 2.0)),
                )
        }
        Loading::Idle => {
            let query = state.library.search.query();
            let (title, message) = nothing_here(view, query);
            theme.list_message(&title, &message)
        }
    };
    // Loading rows may be taller than the window.
    col()
        .w_full()
        .grow(1.0)
        .shrink()
        .min_h(0.0)
        .clip_rounded(0.0)
        .child(content)
}

/// Below the list: the next page is on its way, or did not come.
fn end(state: &State, look: &Look) -> Option<El> {
    let theme = &look.theme;
    let content = match state.home_loading() {
        Loading::More => theme.spinner(24.0, Ink::Selected),
        Loading::Failed(_) if !state.is_home_bare() => row()
            .items_center()
            .gap(PAGE_MARGIN)
            .child(theme.words(
                "The next ones didn’t load.",
                Lettering::Small,
                Ink::TextSecondary,
            ))
            .child(
                Button::new("Try again")
                    .look(ButtonLook::Quiet)
                    .size(ButtonSize::Small)
                    .show(theme, |state: &mut State, _| state.retry_home()),
            ),
        Loading::Idle | Loading::First | Loading::Failed(_) => return None,
    };
    let strip = row().w_full().h(END_HEIGHT).center().child(content);
    Some(strip.mb(look.bottom))
}
