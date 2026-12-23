use serde_json::json;

use super::*;
use crate::platform::network::test_server::{Canned, Seen, TestServer};

fn source(server: &TestServer) -> Subsonic {
    Subsonic::new(SubsonicConnection {
        server_url: server.url(),
        username: "ana".to_owned(),
        salt: "salt-1".to_owned(),
        token: "token-1".to_owned(),
    })
}

fn ok(mut body: Value) -> Canned {
    body["status"] = json!("ok");
    Canned::new(200, json!({ "subsonic-response": body }).to_string())
}

fn serving(body: Value) -> TestServer {
    TestServer::answering(move |_| ok(body.clone()))
}

fn page(offset: usize, query: &str) -> TrackPage {
    TrackPage {
        offset,
        limit: 50,
        query: query.to_owned(),
        ..TrackPage::default()
    }
}

fn asked(request: &Seen, names: &[&str]) -> Vec<String> {
    names
        .iter()
        .map(|name| request.query(name).unwrap_or_default())
        .collect()
}

#[test]
fn searches_one_kind_of_thing_at_a_time() {
    // Given a library
    let server = serving(json!({ "searchResult3": {
        "song": [{ "id": "s1", "title": "One" }],
        "album": [{ "id": "al-1", "name": "Blue" }],
        "artist": [{ "id": "ar-1", "name": "Nina" }],
    }}));
    let source = source(&server);

    // When tracks, albums and artists are asked for
    let songs = source.tracks(&page(0, "  night drive  ")).unwrap();
    let albums = source.albums(&page(50, "blue")).unwrap();
    let artists = source.artists(&page(0, "")).unwrap();

    // Then each search counts only its own kind
    assert_eq!((songs.len(), albums.len(), artists.len()), (1, 1, 1));
    let requests = server.requests();
    assert_eq!(requests[0].path(), "/rest/search3.view");
    let names = [
        "query",
        "songCount",
        "albumCount",
        "artistCount",
        "songOffset",
    ];
    assert_eq!(
        asked(&requests[0], &names),
        ["night drive", "50", "0", "0", "0"]
    );
    let names = ["query", "songCount", "albumCount", "albumOffset"];
    assert_eq!(asked(&requests[1], &names), ["blue", "0", "50", "50"]);
    let names = ["albumCount", "artistCount", "artistOffset"];
    assert_eq!(asked(&requests[2], &names), ["0", "50", "0"]);
}

#[test]
fn lists_every_song_of_an_artists_albums_by_title() {
    // Given an artist with more albums than are read at once
    let server = TestServer::answering(|request| {
        let id = request.query("id").unwrap_or_default();
        if request.path() == "/rest/getArtist.view" {
            let albums: Vec<_> = (0..7)
                .map(|n| json!({ "id": n.to_string(), "name": "A" }))
                .collect();
            ok(json!({ "artist": { "album": albums } }))
        } else {
            let title = if id == "6" { "apple" } else { "Banana" };
            ok(json!({ "album": { "song": [{ "id": id, "title": title }] } }))
        }
    });

    // When the artist is opened
    let detail = source(&server).artist_detail("ar-1").unwrap();

    // Then all songs are there, ordered without regard to case
    assert_eq!((detail.albums.len(), detail.tracks.len()), (7, 7));
    assert_eq!(detail.tracks[0].title, "apple");
}

#[test]
fn fails_the_artist_when_an_album_cannot_be_read() {
    // Given an album the server cannot give
    let server = TestServer::answering(|request| match request.path() {
        "/rest/getArtist.view" => {
            ok(json!({ "artist": { "album": [{ "id": "al-1", "name": "B" }] } }))
        }
        _ => Canned::new(500, ""),
    });

    // When the artist is opened
    let detail = source(&server).artist_detail("ar-1");

    // Then the failure is reported
    assert_eq!(detail, Err(SourceError::UnexpectedResponse));
}

#[test]
fn reads_albums_playlists_and_favorites() {
    // Given a server with one of each
    let song = json!({ "id": "song-1", "title": "Song One" });
    let server = TestServer::answering(move |request| match request.path() {
        "/rest/getAlbum.view" => ok(json!({ "album": { "song": [song] } })),
        "/rest/getPlaylist.view" => ok(json!({ "playlist": { "entry": [song] } })),
        "/rest/getStarred2.view" => ok(json!({ "starred2": { "song": [song] } })),
        "/rest/getRandomSongs.view" => ok(json!({ "randomSongs": { "song": [song] } })),
        _ => ok(
            json!({ "playlists": { "playlist": [{ "id": "p1", "name": "Trip", "songCount": 4 }] } }),
        ),
    });
    let source = source(&server);

    // When each is asked for
    let album = source.album_tracks("al-1").unwrap();
    let entries = source.playlist_tracks("p1").unwrap();
    let favorites = source.favorite_tracks().unwrap();
    let ids = source.favorite_ids().unwrap();
    let playlists = source.playlists().unwrap();
    let random = source.random_tracks(3).unwrap();

    // Then each is read from its own section
    assert_eq!((album.len(), favorites.len(), random.len()), (1, 1, 1));
    assert_eq!(entries[0].playlist_entry_id.as_deref(), Some("0"));
    assert_eq!(ids, ["song-1"]);
    assert_eq!(playlists[0].track_count, 4);
    let requests = server.requests();
    assert_eq!(
        asked(&requests[0], &["id", "u", "t", "s"]),
        ["al-1", "ana", "token-1", "salt-1"]
    );
    assert_eq!(asked(&requests[5], &["size"]), ["3"]);
}

#[test]
fn rejects_replies_without_the_section_asked_for() {
    // Given replies that are ok but hold nothing
    let server = serving(json!({}));
    let source = source(&server);

    // When sections are asked for
    let errors = [
        source.album_tracks("a").err(),
        source.playlist_tracks("p").err(),
        source.favorite_tracks().err(),
        source.albums(&page(0, "")).err(),
        source.artist_detail("a").err(),
    ];

    // Then each is unexpected, while an empty search is just empty
    assert_eq!(errors, [Some(SourceError::UnexpectedResponse); 5]);
    assert_eq!(source.tracks(&page(0, "")), Ok(Vec::new()));
    assert_eq!(source.playlists(), Ok(Vec::new()));
}

#[test]
fn changes_playlists_and_favorites_and_scrobbles() {
    // Given a server that accepts changes
    let server = serving(json!({ "playlist": { "id": "new-1" } }));
    let source = source(&server);

    // When each change is made
    let id = source.create_playlist("Mix").unwrap();
    source.delete_playlist("p1").unwrap();
    source.add_to_playlist("p1", "s1").unwrap();
    source.set_favorite("s1", true).unwrap();
    source.set_favorite("s1", false).unwrap();
    source.report_play("s1", 1234).unwrap();

    // Then the server is told in its own words
    assert_eq!(id, "new-1");
    let sent: Vec<_> = server
        .requests()
        .iter()
        .map(|r| {
            let own = r
                .target
                .split_once("f=json&")
                .map(|(_, own)| own.to_owned());
            format!("{} {}", r.path(), own.unwrap_or_default())
        })
        .collect();
    assert_eq!(
        sent,
        [
            "/rest/createPlaylist.view name=Mix",
            "/rest/deletePlaylist.view id=p1",
            "/rest/updatePlaylist.view playlistId=p1&songIdToAdd=s1",
            "/rest/star.view id=s1",
            "/rest/unstar.view id=s1",
            "/rest/scrobble.view id=s1&time=1234&submission=true",
        ]
    );
}

#[test]
fn removes_a_song_from_where_it_is_now() {
    // Given a playlist that lost its first song after the page was loaded
    let server = serving(json!({ "playlist": { "entry": [
        { "id": "b", "title": "B" }, { "id": "c", "title": "C" }, { "id": "b", "title": "B" },
    ]}}));
    let entry = |id: &str, position: &str| Track {
        id: id.to_owned(),
        playlist_entry_id: Some(position.to_owned()),
        ..Track::default()
    };

    // When songs are removed by the places they had, one of which is gone altogether
    let source = source(&server);
    let removed = [entry("c", "2"), entry("b", "3"), entry("a", "0")]
        .map(|entry| source.remove_from_playlist("p1", &entry));

    // Then each is taken from its place now, and nothing else is
    assert_eq!(removed, [Ok(()), Ok(()), Ok(())]);
    let requests = server.requests();
    let sent: Vec<_> = requests
        .iter()
        .filter_map(|request| request.target.split_once("songIndexToRemove="))
        .map(|(_, index)| index)
        .collect();
    assert_eq!(sent, ["1", "2"]);
}

#[test]
fn looks_up_the_new_playlist_on_an_older_server() {
    // Given a server that creates without saying what
    let server = TestServer::answering(|request| match request.path() {
        "/rest/getPlaylists.view" => ok(json!({ "playlists": { "playlist": [
            { "id": "old", "name": "Mix" }, { "id": "new", "name": "Mix" },
        ]}})),
        _ => ok(json!({})),
    });

    // When a playlist is created
    let id = source(&server).create_playlist("Mix");

    // Then the newest of that name is it
    assert_eq!(id, Ok("new".to_owned()));
}

#[test]
fn tells_a_refused_login_from_other_refusals() {
    use SourceError::{Unauthorized, UnexpectedResponse};
    // Given replies that say no
    let codes = [40, 41, 50];

    // When a change is made against each
    let answers = codes.map(|code| {
        let body =
            json!({ "subsonic-response": { "status": "failed", "error": { "code": code } } });
        let server = TestServer::answering(move |_| Canned::new(200, body.to_string()));
        source(&server).set_favorite("s1", true)
    });

    // Then only login problems are unauthorized
    assert_eq!(
        answers,
        [
            Err(Unauthorized),
            Err(Unauthorized),
            Err(UnexpectedResponse)
        ]
    );
}

#[test]
fn has_no_lyrics_to_ask_for_without_an_address() {
    // Given a track without a lyrics address
    let server = serving(json!({}));

    // When lyrics are asked for
    let lyrics = source(&server).lyrics(&Track::default());

    // Then nothing is sent
    assert_eq!(lyrics, Ok(None));
    assert!(server.requests().is_empty());
}
