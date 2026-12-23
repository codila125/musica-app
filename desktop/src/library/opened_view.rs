//! How an album, artist, playlist or favorites page looks.

use rune::{El, GrowthSpec, col, el};

use super::browse_row::BrowseRow;
use super::collection_hero::{COLLECTION_HERO_HEIGHT, collection_hero};
use super::hero::{HERO_HEIGHT, hero};
use super::lines::{Line, Section};
use super::long_list::{arriving, long_list};
use super::look::Look;
use super::opened_page::{Contents, OpenedPage};
use super::search::Search;
use super::song_queue::SongReference;
use super::song_row::{RowStart, SONG_ROW_HEIGHT, SongRow, row_key};
use crate::music::SourceKind;
use crate::shell::navigation::SearchBar;
use crate::shell::route::Route;
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize, IconButton};
use crate::ui::field::SearchField;
use crate::ui::message::{MessagePage, Mood};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::PAGE_MARGIN;
use crate::ui::words::Lettering;

const HEADING_HEIGHT: f32 = 52.0;
const SHOW_ALL_HEIGHT: f32 = 60.0;
const LOADING_HEIGHT: f32 = 420.0;
const MESSAGE_HEIGHT: f32 = 190.0;

pub fn show(state: &State, look: &Look, route: &Route) -> El {
    let page = col().w_full().h_full().child(header(state, look, route));
    let Some(opened) = state.library.opened.page(route) else {
        return page;
    };
    if let Some(problem) = problem(state, look, opened) {
        return page.child(problem);
    }
    page.child(lines(look, opened))
}

fn header(state: &State, look: &Look, route: &Route) -> El {
    let can_search = matches!(route, Route::Playlist(_) | Route::Favorites(_));
    if can_search && state.navigation.search() == SearchBar::Open {
        let field = SearchField {
            query: state.library.search.edit(),
            placeholder: "Search songs",
        };
        return field.show(&look.theme, &Search::ACTIONS);
    }
    let search = can_search.then(|| {
        IconButton::new(Glyph::Search, "Search songs")
            .show(&look.theme, |state: &mut State, tx| state.open_search(tx))
    });
    look.theme.back_header(search, |state: &mut State, _| {
        state.go_back();
    })
}

fn title(route: &Route) -> &str {
    match route {
        Route::Album(target) | Route::Artist(target) | Route::Playlist(target) => &target.name,
        Route::Favorites(_) => "Favorites",
    }
}

/// A whole page that says why there are no songs, and what to do about it.
fn problem(state: &State, look: &Look, page: &OpenedPage) -> Option<El> {
    let is_gone = state.is_playlist_gone(&page.origin);
    if !is_gone && !matches!(page.contents, Contents::Failed) {
        return None;
    }
    let title = match page.route {
        _ if is_gone => "This playlist is gone",
        Route::Album(_) => "Can’t load this album",
        Route::Artist(_) => "Can’t load this artist",
        Route::Playlist(_) => "Can’t load this playlist",
        Route::Favorites(_) => "Can’t load your Favorites",
    };
    let message = if is_gone {
        "It may have been deleted on your server."
    } else if state.sources.active_kind() == Some(SourceKind::Local) {
        "Something went wrong while reading your songs."
    } else {
        "Check that your server is on and this computer is connected."
    };
    let action = if is_gone {
        Button::primary("Back to playlists").show(&look.theme, |state: &mut State, _| {
            state.go_back();
        })
    } else {
        let route = page.route.clone();
        Button::primary("Try again").show(&look.theme, move |state: &mut State, _| {
            state.retry_opened(&route);
        })
    };
    let message = MessagePage {
        title,
        message,
        mood: Mood::Failure,
    };
    let message = message.show(&look.theme, look.width, Some(action));
    Some(el().w_full().grow(1.0).min_h(0.0).shrink().child(message))
}

fn lines(look: &Look, page: &OpenedPage) -> El {
    let (named, measured, built) = (page.route.clone(), page.route.clone(), page.route.clone());
    let look_of_rows = look.clone();
    let hero_height = match page.route {
        Route::Album(_) | Route::Artist(_) => HERO_HEIGHT,
        Route::Playlist(_) | Route::Favorites(_) => COLLECTION_HERO_HEIGHT,
    };
    let rows = col()
        .growth(GrowthSpec::default())
        .virtual_rows(
            page.lines.len(),
            SONG_ROW_HEIGHT,
            move |state: &State, place| {
                let page = state.library.opened.page(&named);
                page.map_or_else(String::new, |page| line_key(page, place))
                    .into()
            },
            move |state: &State, place| {
                let page = state.library.opened.page(&built);
                page.map_or_else(el, |page| {
                    let entry = line(state, &look_of_rows, (page, place));
                    if place == 0 {
                        entry
                    } else {
                        arriving(state, &look_of_rows, (&page.key, place), entry)
                    }
                })
            },
        )
        .virtual_rows_version((page.version, &page.key))
        .virtual_row_heights(move |state: &State, place| {
            let page = state.library.opened.page(&measured)?;
            page.lines.get(place).map(|line| match line {
                Line::Hero => hero_height,
                Line::Loading => LOADING_HEIGHT,
                Line::Empty => MESSAGE_HEIGHT,
                Line::Heading(_) => HEADING_HEIGHT,
                Line::Song(_) | Line::Album(_) => SONG_ROW_HEIGHT,
                Line::ShowAll(_) => SHOW_ALL_HEIGHT,
            })
        })
        .virtual_row_heights_version((page.version, &page.key));
    long_list(look, (&page.key, title(&page.route)), rows)
}

fn line_key(page: &OpenedPage, place: usize) -> String {
    match page.lines.get(place) {
        Some(Line::Song(song)) => page.shown.get(*song).map_or_else(String::new, row_key),
        Some(line) => format!("{line:?}"),
        None => String::new(),
    }
}

fn line(state: &State, look: &Look, (page, place): (&OpenedPage, usize)) -> El {
    let theme = &look.theme;
    match page.lines.get(place) {
        None => el(),
        Some(Line::Hero) => {
            let content = (page, title(&page.route));
            match page.route {
                Route::Album(_) | Route::Artist(_) => hero(state, look, content),
                Route::Playlist(_) | Route::Favorites(_) => collection_hero(state, look, content),
            }
        }
        Some(Line::Loading) => el().w_full().h(LOADING_HEIGHT).child(theme.loading_rows()),
        Some(Line::Empty) => {
            let (title, message) = nothing_here(state, &page.route);
            theme.list_message(title, message)
        }
        Some(Line::Heading(section)) => heading(look, *section),
        Some(Line::Song(song)) => page.shown.get(*song).map_or_else(el, |track| {
            let start = if matches!(page.route, Route::Album(_)) {
                RowStart::Number(song + 1)
            } else {
                RowStart::Cover
            };
            let row = SongRow {
                track,
                song: SongReference::new(&page.origin, track),
                start,
            };
            row.show(state, look)
        }),
        Some(Line::Album(album)) => album_line(state, look, (page, *album)),
        Some(Line::ShowAll(section)) => show_all(look, (&page.route, *section)),
    }
}

fn nothing_here(state: &State, route: &Route) -> (&'static str, &'static str) {
    match route {
        Route::Album(_) => ("No songs here", "This album is empty on your server."),
        Route::Artist(_) => (
            "Nothing here",
            "This artist has no songs or albums on your server.",
        ),
        _ if !state.library.search.query().is_empty() => {
            ("No songs found", "Check the spelling and try again.")
        }
        Route::Playlist(_) => ("No songs yet", "Choose Add to playlist in any song’s menu."),
        Route::Favorites(_) => (
            "No songs yet",
            "Choose Add to Favorites in any song’s menu.",
        ),
    }
}

fn heading(look: &Look, section: Section) -> El {
    let words = look
        .theme
        .words(section.title(), Lettering::Section, Ink::Text);
    el().w_full()
        .h(HEADING_HEIGHT)
        .items_center()
        .px(PAGE_MARGIN)
        .child(words.role("heading").label(section.title()))
}

fn album_line(state: &State, look: &Look, (page, place): (&OpenedPage, usize)) -> El {
    let album = page.music().and_then(|music| music.albums.get(place));
    let Some(album) = album else {
        return el();
    };
    let Some(target) = state.target(&album.id, &album.name) else {
        return el();
    };
    let year = album.year.map(|year| year.to_string());
    let details = [album.artist.clone(), year];
    let details = details.into_iter().flatten().collect::<Vec<_>>();
    let row = BrowseRow {
        title: &album.name,
        details: &details.join(" · "),
        picture: album.artwork_url.as_deref(),
        route: Route::Album(target),
        height: SONG_ROW_HEIGHT,
    };
    row.show(state, look)
}

fn show_all(look: &Look, (route, section): (&Route, Section)) -> El {
    let route = route.clone();
    let button = Button::new("Show all")
        .look(ButtonLook::Quiet)
        .size(ButtonSize::Small)
        .show(&look.theme, move |state: &mut State, _| {
            state.show_all(&route, section);
        })
        .label(format!("Show all {}", section.title().to_lowercase()));
    el().w_full()
        .h(SHOW_ALL_HEIGHT)
        .items_center()
        .px(PAGE_MARGIN)
        .child(button)
}
