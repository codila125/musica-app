use super::*;
use crate::platform::audio::test_server::{Behavior, TestServer};

fn track() -> Vec<u8> {
    (0..200_000u32).flat_map(u32::to_le_bytes).collect()
}

fn start(server: &TestServer) -> Download {
    Download::start(&server.address(), Arc::default()).unwrap()
}

#[test]
fn reads_a_whole_track() {
    // Given a server with ranges
    let server = TestServer::start(track(), Behavior::Ranges);
    let mut download = start(&server);

    // When the track is read to its end
    let mut bytes = Vec::new();
    download.read_to_end(&mut bytes).unwrap();

    // Then nothing is missing, and its size was known
    assert_eq!(bytes, track());
    assert!(download.is_seekable());
    assert_eq!(download.byte_len(), Some(800_000));
}

#[test]
fn jumps_with_a_new_request() {
    // Given a download that has only begun
    let server = TestServer::start(track(), Behavior::Ranges);
    let mut download = start(&server);
    let mut bytes = [0; 4];

    // When it jumps far ahead, and back
    download.seek(SeekFrom::End(-4)).unwrap();
    download.read_exact(&mut bytes).unwrap();
    let last = u32::from_le_bytes(bytes);
    download.seek(SeekFrom::Start(40)).unwrap();
    download.read_exact(&mut bytes).unwrap();

    // Then it reads what lies there
    assert_eq!(last, 199_999);
    assert_eq!(u32::from_le_bytes(bytes), 10);
}

#[test]
fn reads_a_stream_of_unknown_size() {
    // Given a server that converts tracks as it sends them
    let server = TestServer::start(track(), Behavior::Endless);
    let mut download = start(&server);

    // When the stream is read
    let mut bytes = Vec::new();
    download.read_to_end(&mut bytes).unwrap();

    // Then it is complete, and nothing claims that it could jump
    assert_eq!(bytes, track());
    assert!(!download.is_seekable());
    assert_eq!(download.byte_len(), None);
}

#[test]
fn continues_after_a_dropped_connection() {
    // Given servers that hang up in the middle of the first answer
    let servers = [Behavior::DropsWithRanges, Behavior::DropsWithoutRanges]
        .map(|behavior| TestServer::start(track(), behavior));

    // When the track is read from each
    let results = servers.each_ref().map(|server| {
        let mut bytes = Vec::new();
        start(server).read_to_end(&mut bytes).unwrap();
        bytes
    });

    // Then it is whole, and it took a second request
    assert!(results.iter().all(|bytes| *bytes == track()));
    assert!(servers.iter().all(|server| server.requests() >= 2));
}

#[test]
fn ends_where_the_track_ends_when_the_size_was_a_guess() {
    // Given a server that promises more than it has
    let server = TestServer::start(track(), Behavior::PromisesTooMuch);
    let mut download = start(&server);

    // When the track is read
    let mut bytes = Vec::new();
    download.read_to_end(&mut bytes).unwrap();

    // Then it ends without an error
    assert_eq!(bytes, track());
}

#[test]
fn tells_a_missing_track_from_a_missing_server() {
    // Given a server without the track, and an address where nobody listens
    let server = TestServer::start(track(), Behavior::NotFound);
    let closed = std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();

    // When both are opened
    let missing_track = Download::start(&server.address(), Arc::default()).err();
    let missing_server = Download::start(&format!("http://{closed}/"), Arc::default()).err();

    // Then only the second is worth trying again later
    assert_eq!(missing_track, Some(PlaybackFailure::Unplayable));
    assert_eq!(missing_server, Some(PlaybackFailure::Unreachable));
}

#[test]
fn stops_waiting_when_interrupted() {
    // Given a server that stops in the middle without hanging up
    let server = TestServer::start(track(), Behavior::Stalls);
    let signals = Arc::new(Signals::default());
    let mut download = Download::start(&server.address(), Arc::clone(&signals)).unwrap();
    let reader = thread::spawn(move || download.read_to_end(&mut Vec::new()));

    // When the reader is interrupted
    signals
        .is_interrupted
        .store(true, std::sync::atomic::Ordering::Release);
    let error = reader.join().unwrap().unwrap_err();

    // Then it returns at once with an error that does not blame the server
    assert_eq!(error.kind(), io::ErrorKind::Other);
    assert!(!signals.is_unreachable());
}
