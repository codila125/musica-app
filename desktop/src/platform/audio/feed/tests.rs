use std::time::{Duration, Instant};

use super::*;
use crate::platform::audio::test_server::{Behavior, TestServer};
use crate::platform::audio::test_support::{asset, shift, tone_error, wav};
use crate::platform::audio::units::Frame;
use crate::platform::paths::TestFolder;

fn feed(uri: String, start: f64) -> Feed {
    Feed::open(
        &AudioItem {
            track_id: "a".to_owned(),
            uri,
        },
        start,
    )
}

fn rest_of(feed: &Feed) -> (Vec<Frame>, End) {
    let give_up = Instant::now() + Duration::from_secs(20);
    let mut frames = Vec::new();
    while Instant::now() < give_up {
        match feed.take() {
            Supply::Sound(chunk) => frames.extend(chunk.frames),
            Supply::Waiting => thread::sleep(Duration::from_millis(1)),
            Supply::Over(end) => return (frames, end),
        }
    }
    panic!("the feed neither ended nor went on");
}

#[test]
fn decodes_a_track_from_a_position() {
    // Given half a second of sound on a server
    let server = TestServer::start(asset("half-b.flac"), Behavior::Ranges);

    // When it is opened a quarter of a second in
    let feed = feed(server.address(), 0.25);
    let (frames, end) = rest_of(&feed);

    // Then exactly the rest arrives
    assert_eq!(end, End::Complete);
    assert_eq!(frames.len(), 22_100 - 11_025);
    assert!(tone_error(&frames, 44_100, 22_000 + 11_025) < 0.0001);
    assert!((feed.duration().unwrap() - 0.501).abs() < 0.001);
}

#[test]
fn plays_again_after_its_end() {
    // Given a feed that has ended
    let server = TestServer::start(asset("half-b.flac"), Behavior::Ranges);
    let feed = feed(server.address(), 0.0);
    rest_of(&feed);

    // When it goes back to the start
    feed.seek(0.0);
    let (frames, _) = rest_of(&feed);

    // Then the whole track arrives again
    assert_eq!(frames.len(), 22_100);
}

#[test]
fn jumps_back_in_a_stream_without_ranges() {
    // Given a converted stream, played to its end
    let server = TestServer::start(asset("half-b.mp3"), Behavior::Endless);
    let feed = feed(server.address(), 0.0);
    rest_of(&feed);

    // When it goes back to the middle
    feed.seek(0.25);
    let (frames, end) = rest_of(&feed);

    // Then it is asked for again and plays from there
    assert_eq!(end, End::Complete);
    assert_eq!(shift(&frames, 44_100, 22_000 + 11_025), 0);
    assert_eq!(server.requests(), 2);
}

#[test]
fn stays_a_few_seconds_ahead_and_no_more() {
    // Given a track of 30 seconds
    let server = TestServer::start(wav(8_000, 0..240_000), Behavior::Ranges);

    // When it is opened and nothing is taken
    let feed = feed(server.address(), 0.0);
    while !feed.has_ready(SECONDS_AHEAD) {
        thread::sleep(Duration::from_millis(1));
    }
    thread::sleep(Duration::from_millis(50));

    // Then decoding waits at five seconds
    assert!(!feed.has_ready(SECONDS_AHEAD + 1.0));
}

#[test]
fn leaves_a_slow_server_at_once_for_another_position() {
    // Given a feed stuck in the middle of a track
    let server = TestServer::start(wav(8_000, 0..16_000), Behavior::Stalls);
    let feed = feed(server.address(), 0.0);
    while !feed.has_ready(0.8) {
        thread::sleep(Duration::from_millis(1));
    }

    // When it is sent back to the start
    feed.seek(0.0);

    // Then it plays from there although the server never answered
    let start = Instant::now();
    while !feed.has_ready(0.5) {
        thread::sleep(Duration::from_millis(1));
    }
    assert!(start.elapsed() < Duration::from_secs(2));
}

#[test]
fn says_when_a_track_cannot_be_played() {
    // Given a server that answers with an error page, and one that is not there
    let page = TestServer::start(b"<html>Sorry</html>".repeat(100), Behavior::Ranges);
    let closed = std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();

    // When both are opened
    let ends = [page.address(), format!("http://{closed}/")].map(|uri| rest_of(&feed(uri, 0.0)).1);

    // Then only the first is the track's fault
    let expected = [PlaybackFailure::Unplayable, PlaybackFailure::Unreachable].map(End::Failed);
    assert_eq!(ends, expected);
}

#[test]
fn jumps_back_in_a_file_that_was_removed_meanwhile() {
    // Given a file that has played, and is then removed
    let folder = TestFolder::new();
    let path = folder.path().join("song.flac");
    std::fs::write(&path, asset("half-b.flac")).unwrap();
    let feed = feed(format!("file://{}", path.display()), 0.0);
    rest_of(&feed);
    std::fs::remove_file(&path).unwrap();

    // When it goes back to the start
    feed.seek(0.0);
    let (frames, end) = rest_of(&feed);

    // Then the whole track arrives again
    assert_eq!((frames.len(), end), (22_100, End::Complete));
}
