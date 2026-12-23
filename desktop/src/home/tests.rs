use crate::music::{AlbumSummary, ArtistSummary, SourceError, SourceKind, Track};
use crate::player::QueueOrigin;
use crate::player::test_support::{ids, track, tracks};
use crate::preferences::LibraryView;
use crate::state::paged_list::{Loading, PAGE_SIZE};
use crate::state::testing::{Bench, FakeSource};

fn album(name: &str) -> AlbumSummary {
    AlbumSummary {
        id: name.to_owned(),
        name: name.to_owned(),
        artist: None,
        year: None,
        artwork_url: None,
    }
}

fn a_large_library() -> FakeSource {
    let songs: Vec<Track> = (0..PAGE_SIZE + 5)
        .map(|number| track(&format!("song {number}")))
        .collect();
    FakeSource::with_songs(songs)
}

#[test]
fn loads_more_songs_and_lines_them_up_near_the_end() {
    // Given a library larger than a page
    let mut bench = Bench::with_source(a_large_library());
    let origin = QueueOrigin::Songs(SourceKind::Jellyfin);
    assert_eq!(bench.state.home.songs().len(), PAGE_SIZE);

    // When the listener is far from the end, and then near it
    let is_early = bench.state.load_home_near_end(10);
    let is_near = bench.state.load_home_near_end(PAGE_SIZE - 3);
    bench.settle();
    bench.state.press_play(&origin);

    // Then the rest is loaded once, and the player plays on into it
    assert!(!is_early && is_near);
    assert_eq!(bench.state.home.songs().len(), PAGE_SIZE + 5);
    assert_eq!(bench.state.playback.player().queue().len(), PAGE_SIZE + 5);
}

#[test]
fn loads_a_view_when_it_is_first_shown() {
    // Given a library with an album and an artist
    let mut source = FakeSource::with_songs(tracks(&["a"]));
    source.albums = vec![album("Low")];
    source.artists = vec![ArtistSummary {
        id: "anna".to_owned(),
        name: "Anna".to_owned(),
        artwork_url: None,
    }];
    let mut bench = Bench::with_source(source);
    let before = bench.state.home.albums.items().len();

    // When the listener looks at the albums
    bench.state.select_view(LibraryView::Albums);
    bench.settle();

    // Then they are there, while artists wait and songs stay
    assert_eq!((before, bench.state.home.albums.items().len()), (0, 1));
    assert_eq!(bench.state.home.artists.items(), []);
    assert_eq!(ids(bench.state.home.songs()), ["a"]);
}

#[test]
fn asks_again_after_a_failure() {
    // Given a server that did not answer
    let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));
    let failed = bench.state.home_loading();

    // When the listener tries again
    bench.state.retry_home();

    // Then the songs load once more
    assert_eq!(failed, Loading::Failed(SourceError::Unreachable));
    assert_eq!(bench.state.home_loading(), Loading::First);
}
