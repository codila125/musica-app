//! Pages with made-up music, for pictures of the app and for tests. Debug builds only.

use std::sync::Arc;

use super::opened_page::Music;
use super::search::Search;
use super::song_queue::SongReference;
use crate::music::{AlbumSummary, ArtistSummary, PlaylistSummary, SourceKind, Track};
use crate::player::QueueOrigin;
use crate::preferences::LibraryView;
use crate::shell::route::{Route, Target};
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::state::collections::Collections;
use crate::state::paged_list::PagedList;
use crate::state::saving::Saving;
use crate::ui::covers::Covers;
use crate::ui::gallery::Scene;
use crate::ui::overlay::Place;
use crate::ui::palette::{PaletteName, ThemePreference};
use crate::ui::picture_files::Material;

const SOURCE: SourceKind = SourceKind::Jellyfin;
const SONGS: QueueOrigin = QueueOrigin::Songs(SOURCE);
const ALBUM_NAMES: [&str; 6] = [
    "Low Tide",
    "The Long Way Home from the Harbour",
    "Embers",
    "Night Swimming",
    "Paper Moons",
    "Slow Light",
];
const ARTIST_NAMES: [&str; 4] = [
    "Nina Holm",
    "The Quiet Hours",
    "Marlow",
    "Ada & the Lanterns",
];
const SONG_NAMES: [&str; 8] = [
    "Blue Hour",
    "Ferry to Nowhere",
    "Salt on the Window",
    "Half Asleep in the Garden",
    "Blue Lanterns over the Water, Reprise",
    "Undertow",
    "First Snow",
    "Everything We Left on the Shore",
];
/// Stand in for covers. One in three songs has none.
const COVERS: [Material; 4] = [
    Material::Sun,
    Material::Danger,
    Material::Play,
    Material::Arc,
];

/// For `--scene`: every page that lists music, in each palette or in the one it is told apart by.
pub static SCENES: &[Scene] = &[
    ("home-sunset", |state| home(state, PaletteName::Sunset)),
    ("home-dusk", |state| home(state, PaletteName::Dusk)),
    ("home-night", |state| home(state, PaletteName::Night)),
    ("albums", |state| {
        home(state, PaletteName::Sunset);
        state.select_view(LibraryView::Albums);
    }),
    ("artists", |state| {
        home(state, PaletteName::Dusk);
        state.select_view(LibraryView::Artists);
    }),
    ("home-search", |state| {
        home(state, PaletteName::Night);
        search(state, "blue");
    }),
    ("first-run", |state| {
        dress(state, PaletteName::Sunset);
        state.sources.pretend(None);
    }),
    ("album", |state| {
        home(state, PaletteName::Sunset);
        open_album(state);
    }),
    ("artist", |state| open_artist(state, PaletteName::Night)),
    ("playlists", |state| {
        home(state, PaletteName::Sunset);
        state.select_tab(Tab::Playlists);
    }),
    ("playlist", |state| open_playlist(state, PaletteName::Dusk)),
    ("offline", |state| {
        home(state, PaletteName::Dusk);
        state.select_tab(Tab::Offline);
    }),
    ("song-menu", |state| {
        home(state, PaletteName::Dusk);
        open_menu(state);
    }),
];

fn dress(state: &mut State, palette: PaletteName) {
    state.appearance.preference = ThemePreference::Named(palette);
    state.covers = Covers::new(Arc::new(move |address: &str| {
        let number = address.trim_start_matches("cover ").chars().next();
        let number = number.and_then(|digit| digit.to_digit(10)).unwrap_or(0);
        let material = COVERS.get(usize::try_from(number).ok()?)?;
        Some(material.bytes(palette).to_vec())
    }));
}

fn cover(number: usize) -> Option<String> {
    (number % 3 != 2).then(|| format!("cover {}", number % COVERS.len()))
}

fn named(names: &[&str], number: usize) -> String {
    let name = names.get(number % names.len());
    name.copied().unwrap_or_default().to_owned()
}

pub fn songs(count: usize) -> Vec<Track> {
    (0..count)
        .zip(0_u64..)
        .map(|(number, length)| Track {
            id: format!("song {number}"),
            uri: format!("https://music.example/{number}.flac"),
            title: named(&SONG_NAMES, number),
            artist: Some(named(&ARTIST_NAMES, number)),
            album: Some(named(&ALBUM_NAMES, number)),
            duration_ms: 154_000 + 17_000 * (length % 9),
            artwork_url: cover(number),
            format: Some("flac".to_owned()),
            playlist_entry_id: Some(format!("entry {number}")),
            ..Track::default()
        })
        .collect()
}

fn albums(count: usize) -> Vec<AlbumSummary> {
    (0..count)
        .zip(1998..)
        .map(|(number, year)| AlbumSummary {
            id: format!("album {number}"),
            name: named(&ALBUM_NAMES, number),
            artist: Some(named(&ARTIST_NAMES, number)),
            year: Some(year),
            artwork_url: cover(number),
        })
        .collect()
}

fn artists() -> Vec<ArtistSummary> {
    (0..24)
        .map(|number| ArtistSummary {
            id: format!("artist {number}"),
            name: named(&ARTIST_NAMES, number),
            artwork_url: cover(number + 1),
        })
        .collect()
}

fn playlists() -> Vec<PlaylistSummary> {
    [("Morning", 24), ("Long drives", 1), ("For the kitchen", 87)]
        .map(|(name, track_count)| PlaylistSummary {
            id: name.to_owned(),
            name: name.to_owned(),
            track_count,
        })
        .into()
}

/// Home with a library, one song playing.
pub fn home(state: &mut State, palette: PaletteName) {
    dress(state, palette);
    state.sources.pretend(Some(SOURCE));
    state.home.songs = PagedList::of(songs(50));
    state.home.albums = PagedList::of(albums(30));
    state.home.artists = PagedList::of(artists());
    let favorites = songs(12).into_iter().map(|song| song.id).collect();
    state.collections = Collections::of(playlists(), favorites);
    state.saving = Saving::of(songs(9));
    state.arrange_offline();
    if let Some(song) = state.songs_of(&SONGS).get(2).cloned() {
        state.press_song(&SongReference::new(&SONGS, &song));
    }
}

fn search(state: &mut State, words: &str) {
    let found = super::song_order::found(state.home.songs(), words);
    state.home.songs = PagedList::of(found);
    state.navigation.open_search(|_| true);
    state.library.search = Search::of(words);
}

fn target(id: &str, name: &str) -> Target {
    Target {
        source: SOURCE,
        id: id.to_owned(),
        name: name.to_owned(),
    }
}

fn open(state: &mut State, route: &Route, music: Music) {
    state.open_page(route.clone());
    state.finish_opened(route, Ok(music));
}

pub fn open_album(state: &mut State) {
    let route = Route::Album(target("album 0", "Low Tide"));
    let music = Music {
        tracks: songs(9),
        picture: cover(0),
        artist: Some("Nina Holm".to_owned()),
        year: Some(1998),
        ..Music::default()
    };
    open(state, &route, music);
}

fn open_artist(state: &mut State, palette: PaletteName) {
    home(state, palette);
    let route = Route::Artist(target("artist 0", "Nina Holm"));
    let music = Music {
        tracks: songs(8),
        albums: albums(6),
        picture: cover(1),
        ..Music::default()
    };
    open(state, &route, music);
}

fn open_playlist(state: &mut State, palette: PaletteName) {
    home(state, palette);
    state.select_tab(Tab::Playlists);
    let music = Music {
        tracks: songs(24),
        ..Music::default()
    };
    open(state, &Route::Playlist(target("Morning", "Morning")), music);
}

fn open_menu(state: &mut State) {
    if let Some(song) = state.songs_of(&SONGS).get(3).cloned() {
        let place = Place::AtPointer { x: 420.0, y: 260.0 };
        state.open_track_menu(&SongReference::new(&SONGS, &song), place);
    }
}
