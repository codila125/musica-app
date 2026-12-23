use super::Action;
use crate::library::song_queue::SongReference;
use crate::music::{SourceKind, Track};
use crate::player::QueueOrigin;
use crate::player::test_support::{ids, track, tracks};
use crate::shell::route::Route;
use crate::state::testing::{Bench, FakeSource};
use crate::ui::overlay::Place;

const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);

fn named(id: &str) -> Track {
    Track {
        artist: Some("Anna".to_owned()),
        playlist_entry_id: Some(format!("entry {id}")),
        ..track(id)
    }
}

fn a_bench() -> Bench {
    let songs = vec![named("a"), named("b")];
    Bench::with_source(FakeSource::with_songs(songs).with_playlist("mix", "Morning"))
}

fn do_with(bench: &mut Bench, song: &SongReference, action: Action) {
    bench.state.open_track_menu(song, Place::Centred);
    bench.state.do_song_action(action);
    bench.settle();
}

#[test]
fn offers_only_what_makes_sense_for_a_song() {
    // Given a song from a server without an album, and nothing playing
    let bench = a_bench();
    let song = SongReference::new(&SONGS, &named("a"));

    // When its menu is made
    let actions = bench.state.song_actions(&song, &named("a"));

    // Then nothing about queues, albums or playlists it is not in is offered
    let expected = [
        Action::AddToPlaylist,
        Action::AddFavorite,
        Action::Download,
        Action::OpenArtist,
    ];
    assert_eq!(actions, expected);
}

#[test]
fn plays_a_song_after_the_current_one() {
    // Given a song that plays, and another
    let mut bench = a_bench();
    bench
        .state
        .press_song(&SongReference::new(&SONGS, &named("b")));
    let song = SongReference::new(&SONGS, &named("a"));
    let actions = bench.state.song_actions(&song, &named("a"));

    // When the other is to play next
    do_with(&mut bench, &song, Action::PlayNext);

    // Then that was on offer, and it is up next
    assert_eq!(actions.first(), Some(&Action::PlayNext));
    let upcoming = bench.state.playback.player().upcoming();
    assert_eq!(upcoming.first().unwrap().id, "a");
}

#[test]
fn marks_a_song_as_a_favorite_and_offers_to_undo_it() {
    // Given a song
    let mut bench = a_bench();
    let song = SongReference::new(&SONGS, &named("a"));

    // When it is added to the favorites
    do_with(&mut bench, &song, Action::AddFavorite);

    // Then the menu offers to take it out
    let actions = bench.state.song_actions(&song, &named("a"));
    assert!(actions.contains(&Action::RemoveFavorite));
}

#[test]
fn removes_a_song_from_the_playlist_that_is_open() {
    // Given a playlist with two songs
    let mut bench = a_bench();
    bench.state.add_to_playlist("mix", &named("a"));
    bench.state.add_to_playlist("mix", &named("b"));
    bench.settle();
    let target = bench.state.target("mix", "Morning").unwrap();
    bench.state.open_page(Route::Playlist(target));
    bench.settle();
    let origin = QueueOrigin::Playlist {
        source: SourceKind::Jellyfin,
        id: "mix".to_owned(),
    };

    // When one is removed
    let song = SongReference::new(&origin, &named("a"));
    do_with(&mut bench, &song, Action::RemoveFromPlaylist);

    // Then the page lists the other
    assert_eq!(ids(bench.state.songs_of(&origin)), ["b"]);
}

#[test]
fn removes_a_saved_song_from_the_computer() {
    // Given a song that is saved
    let mut bench = Bench::with_source(FakeSource::with_songs(tracks(&["a"])));
    bench.serve_audio();
    bench.state.save_track(&track("a"));
    bench.settle();
    let song = SongReference::new(&QueueOrigin::Downloads, &track("a"));

    // When it is removed from the downloads
    do_with(&mut bench, &song, Action::RemoveDownload);

    // Then the saved songs are empty
    assert_eq!(bench.state.offline.songs(), []);
}

#[test]
fn opens_no_menu_for_a_song_that_is_gone() {
    // Given a song that is not in the list any more
    let mut bench = a_bench();
    let song = SongReference::new(&SONGS, &track("gone"));

    // When its menu is asked for
    bench.state.open_track_menu(&song, Place::Centred);

    // Then nothing opens
    assert!(bench.state.track_menu.0.is_none());
}
