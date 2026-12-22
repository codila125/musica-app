use std::thread;

use serde_json::json;

use super::*;
use crate::platform::network::test_server::{Canned, TestServer};
use crate::servers::connection::tests::{jellyfin, subsonic};

fn server() -> TestServer {
    let body = json!({
        "Id": "new",
        "Items": [{ "Id": "p1", "Name": "Trip" }],
        "subsonic-response": {
            "status": "ok",
            "playlists": { "playlist": [{ "id": "p1", "name": "Trip" }] },
        },
    })
    .to_string();
    TestServer::answering(move |_| Canned::new(200, body.clone()).after(Duration::from_millis(20)))
}

#[test]
fn reuses_a_fresh_answer_from_either_server() {
    // Given both kinds of server
    let server = server();
    let sources = [
        jellyfin(&server.url()).source(),
        subsonic(&server.url()).source(),
    ];

    // When playlists are asked for twice
    for source in &sources {
        assert_eq!(source.playlists().unwrap(), source.playlists().unwrap());
    }

    // Then each server was asked once
    assert_eq!(server.requests().len(), 2);
}

#[test]
fn shares_one_load_between_simultaneous_callers() {
    // Given a slow server
    let server = server();
    let source = jellyfin(&server.url()).source();

    // When two callers ask at once
    thread::scope(|scope| {
        scope.spawn(|| source.playlists().unwrap());
        scope.spawn(|| source.playlists().unwrap());
    });

    // Then it is asked once
    assert_eq!(server.requests().len(), 1);
}

#[test]
fn asks_again_after_anything_changes() {
    // Given remembered playlists, playlist tracks and favorites
    let server = server();
    let source = jellyfin(&server.url()).source();
    let read = || {
        source.playlists().unwrap();
        source.playlist_tracks("p1").unwrap();
        source.favorite_ids().unwrap();
    };
    let entry = Track {
        playlist_entry_id: Some("e".to_owned()),
        ..Track::default()
    };
    let changes: [&dyn Fn(); 5] = [
        &|| drop(source.create_playlist("Mix").unwrap()),
        &|| source.delete_playlist("p1").unwrap(),
        &|| source.add_to_playlist("p1", "t").unwrap(),
        &|| source.remove_from_playlist("p1", &entry).unwrap(),
        &|| source.set_favorite("t", true).unwrap(),
    ];
    read();

    // When each change is followed by reading twice
    for change in changes {
        change();
        read();
        read();
    }

    // Then each change cost one request and one fresh read of the three
    assert_eq!(server.requests().len(), 3 + 5 * 4);
}

#[test]
fn keeps_the_answer_after_a_change_that_failed() {
    // Given remembered playlists
    let server = TestServer::answering(|request| match request.method.as_str() {
        "GET" => Canned::new(200, r#"{"Items":[]}"#),
        _ => Canned::new(500, ""),
    });
    let source = jellyfin(&server.url()).source();
    source.playlists().unwrap();

    // When a change fails
    let change = source.delete_playlist("p1");
    source.playlists().unwrap();

    // Then what is remembered still holds
    assert_eq!(change, Err(SourceError::UnexpectedResponse));
    assert_eq!(server.requests().len(), 2);
}

#[test]
fn expires_an_answer_so_that_server_changes_appear() {
    // Given an answer remembered longer ago than it lasts
    let store = Store::new();
    store.read("key", || Ok(1)).unwrap();
    let long_ago = Instant::now().checked_sub(TIME_TO_LIVE).unwrap();
    *locked(&store.slot("key")) = Some((long_ago, 1));

    // When it is read again
    let value = store.read("key", || Ok(2));

    // Then it is loaded anew
    assert_eq!(value, Ok(2));
}

#[test]
fn does_not_remember_failures_or_grow_without_end() {
    // Given a full store and a failed load
    let store = Store::new();
    for n in 0..=MAX_CACHED_RESPONSES {
        store.read(&n.to_string(), || Ok(n)).unwrap();
    }
    let failed = store.read("x", || Err(SourceError::Unreachable));

    // When the same is asked again
    let value = store.read("x", || Ok(7));

    // Then it is loaded, and the oldest were dropped
    assert_eq!((failed, value), (Err(SourceError::Unreachable), Ok(7)));
    assert_eq!(locked(&store.0).len(), MAX_CACHED_RESPONSES);
}

#[test]
fn prints_nothing_it_remembers() {
    // Given remembered playlists
    let server = server();
    let source = jellyfin(&server.url()).source();
    source.playlists().unwrap();

    // When the source is printed
    let printed = format!("{source:?}");

    // Then neither answers nor logins show
    assert!(!printed.contains("Trip") && !printed.contains("token-1"));
}
