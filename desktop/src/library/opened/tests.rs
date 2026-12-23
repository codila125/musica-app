use crate::library::opened_page::Contents;
use crate::library::song_queue::SongReference;
use crate::music::{SourceError, SourceKind};
use crate::player::QueueOrigin;
use crate::player::test_support::{ids, track, tracks};
use crate::shell::route::Route;
use crate::state::testing::{Bench, FakeSource, subsonic};

const FAVORITES: QueueOrigin = QueueOrigin::Favorites(SourceKind::Jellyfin);

fn mix() -> QueueOrigin {
    QueueOrigin::Playlist {
        source: SourceKind::Jellyfin,
        id: "mix".to_owned(),
    }
}

fn a_bench() -> Bench {
    let source = FakeSource::with_songs(tracks(&["a", "b"])).with_playlist("mix", "Morning");
    Bench::with_source(source)
}

fn open_mix(bench: &mut Bench) -> Route {
    let route = Route::Playlist(bench.state.target("mix", "Morning").unwrap());
    bench.state.open_page(route.clone());
    bench.settle();
    route
}

#[test]
fn shows_a_song_added_to_the_playlist_that_is_open() {
    // Given an empty playlist that is open
    let mut bench = a_bench();
    open_mix(&mut bench);

    // When a song is added to it
    bench.state.add_to_playlist("mix", &track("b"));
    bench.settle();

    // Then its page lists the song
    assert_eq!(ids(bench.state.songs_of(&mix())), ["b"]);
}

#[test]
fn takes_a_song_off_the_favorites_when_its_heart_is_pressed() {
    // Given the favorites with one song
    let mut bench = a_bench();
    bench.state.toggle_favorite(&track("a"));
    bench.settle();
    bench
        .state
        .open_page(Route::Favorites(SourceKind::Jellyfin));
    bench.settle();
    assert_eq!(ids(bench.state.songs_of(&FAVORITES)), ["a"]);

    // When another gets a heart and the first loses it
    bench.state.toggle_favorite(&track("b"));
    bench.state.toggle_favorite(&track("a"));

    // Then the page follows at once
    assert_eq!(ids(bench.state.songs_of(&FAVORITES)), ["b"]);
}

#[test]
fn closes_the_pages_of_a_source_that_is_left() {
    // Given a playlist that is open
    let mut bench = a_bench();
    open_mix(&mut bench);

    // When the listener signs in to another server
    bench.state.add_server(subsonic());

    // Then its page has closed
    assert_eq!(bench.state.navigation.route(), None);
    assert!(bench.state.library.opened.0.is_empty());
}

#[test]
fn can_be_tried_again_after_a_failure() {
    // Given a page that did not load
    let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));
    let route = open_mix(&mut bench);
    let page = bench.state.library.opened.page(&route).unwrap();
    assert!(matches!(page.contents, Contents::Failed));

    // When the listener tries again
    bench.state.retry_opened(&route);

    // Then it loads once more
    let page = bench.state.library.opened.page(&route).unwrap();
    assert!(matches!(page.contents, Contents::Loading));
}

#[test]
fn brings_back_the_playlist_that_played_when_the_app_was_closed() {
    // Given a song that played from a playlist when the app was closed
    let mut bench = a_bench();
    bench.state.add_to_playlist("mix", &track("a"));
    bench.settle();
    open_mix(&mut bench);
    let song = bench.state.songs_of(&mix()).first().cloned().unwrap();
    bench.state.press_song(&SongReference::new(&mix(), &song));
    let session = bench.state.preferences.playback_session.clone();
    assert!(session.is_some());

    // When it opens again with the same server
    let source = FakeSource::with_songs(tracks(&["a", "b"])).with_playlist("mix", "Morning");
    let mut bench = bench.relaunch_with(source);
    bench.state.add_to_playlist("mix", &track("a"));
    bench.settle();
    bench.state.restore_queue();
    bench.settle();

    // Then the song is ready to go on, from the same playlist
    let player = bench.state.playback.player();
    assert_eq!(player.current_track().unwrap().id, "a");
    assert_eq!(player.origin(), Some(&mix()));
    assert!(!player.is_playing());
}

#[test]
fn keeps_a_loaded_page_when_loading_it_again_fails() {
    // Given an open playlist with a song
    let mut bench = a_bench();
    bench.state.add_to_playlist("mix", &track("a"));
    let route = open_mix(&mut bench);

    // When it is loaded again while the server is away
    let answer = Err(SourceError::Unreachable);
    bench.state.finish_opened(&route, answer);

    // Then the song is still there
    assert_eq!(ids(bench.state.songs_of(&mix())), ["a"]);
}
