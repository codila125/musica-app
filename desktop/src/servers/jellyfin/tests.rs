use super::*;
use crate::music::SortSelection;
use crate::platform::network::test_server::{Canned, Seen, TestServer};

fn source(server: &TestServer) -> Jellyfin {
    Jellyfin::new(JellyfinConnection {
        server_url: server.url(),
        user_id: "user-1".to_owned(),
        token: "token-1".to_owned(),
        device_id: "device-1".to_owned(),
    })
}

fn serving(body: &'static str) -> TestServer {
    TestServer::answering(move |_| Canned::new(200, body))
}

fn page(offset: usize, query: &str) -> TrackPage {
    TrackPage {
        offset,
        limit: 50,
        query: query.to_owned(),
        sort: SortSelection::default(),
    }
}

fn asked(request: &Seen, names: &[&str]) -> Vec<String> {
    names
        .iter()
        .map(|name| request.query(name).unwrap_or_default())
        .collect()
}

#[test]
fn asks_for_one_sorted_and_searched_page_of_tracks() {
    // Given a library
    let server = serving(r#"{"Items":[{"Id":"t1","Name":"One"}]}"#);
    let newest = TrackPage {
        sort: SortSelection {
            sort: TrackSort::Date,
            direction: SortDirection::Descending,
        },
        ..page(50, "  night drive  ")
    };

    // When a page is asked for
    let tracks = source(&server).tracks(&newest).unwrap();

    // Then the server sorts, searches and pages
    assert_eq!(tracks[0].id, "t1");
    let request = &server.requests()[0];
    assert_eq!(request.path(), "/Items");
    let names = ["userId", "SortBy", "SortOrder", "SearchTerm", "StartIndex"];
    assert_eq!(
        asked(request, &names),
        ["user-1", "DateCreated", "Descending", "night drive", "50"]
    );
    let header = request.header("authorization").unwrap();
    assert!(header.ends_with(r#"Token="token-1""#));
}

#[test]
fn lists_albums_artists_and_the_tracks_of_an_album() {
    // Given a library
    let server = serving(r#"{"Items":[{"Id":"x","Name":"Blue"}]}"#);
    let source = source(&server);

    // When each listing is asked for
    let albums = source.albums(&page(0, "blue")).unwrap();
    let artists = source.artists(&page(0, "")).unwrap();
    let songs = source.album_tracks("album-1").unwrap();

    // Then each asks its own endpoint in its own order
    assert_eq!((albums.len(), artists.len(), songs.len()), (1, 1, 1));
    let requests = server.requests();
    assert_eq!(
        asked(&requests[0], &["IncludeItemTypes", "SortBy", "SearchTerm"]),
        ["MusicAlbum", "SortName", "blue"]
    );
    assert_eq!(requests[1].path(), "/Artists/AlbumArtists");
    assert_eq!(
        asked(&requests[2], &["ParentId", "SortBy"]),
        ["album-1", "ParentIndexNumber,IndexNumber,SortName"]
    );
}

#[test]
fn finds_an_artists_albums_through_their_tracks() {
    // Given an artist with one track on an album
    let server = TestServer::answering(|request| match request.query("Ids") {
        Some(_) => Canned::new(200, r#"{"Items":[{"Id":"album-1","Name":"Funk"}]}"#),
        None => Canned::new(
            200,
            r#"{"Items":[{"Id":"t","Name":"Bend","AlbumId":"album-1"}]}"#,
        ),
    });

    // When the artist is opened
    let detail = source(&server).artist_detail("artist-1").unwrap();

    // Then tracks and their albums are listed, oldest first
    assert_eq!(detail.albums[0].name, "Funk");
    assert_eq!(detail.tracks[0].title, "Bend");
    let requests = server.requests();
    assert_eq!(asked(&requests[0], &["ArtistIds"]), ["artist-1"]);
    assert_eq!(
        asked(&requests[1], &["Ids", "SortBy"]),
        ["album-1", "ProductionYear,SortName"]
    );
}

#[test]
fn skips_the_album_lookup_for_an_artist_without_tracks() {
    // Given an artist with nothing
    let server = serving(r#"{"Items":[]}"#);

    // When the artist is opened
    let detail = source(&server).artist_detail("artist-1").unwrap();

    // Then one request was enough
    assert_eq!(detail, ArtistDetail::default());
    assert_eq!(server.requests().len(), 1);
}

#[test]
fn reads_every_page_of_a_playlist() {
    // Given a playlist of one full page and one more song
    let server = TestServer::answering(|request| {
        let count = if request.query("startIndex").as_deref() == Some("0") {
            50
        } else {
            1
        };
        let items: Vec<_> = (0..count)
            .map(|n| json!({ "Id": n.to_string(), "Name": "n", "PlaylistItemId": "entry" }))
            .collect();
        Canned::new(200, json!({ "Items": items }).to_string())
    });

    // When it is opened
    let tracks = source(&server).playlist_tracks("p 1").unwrap();

    // Then both pages are read
    assert_eq!(tracks.len(), 51);
    assert_eq!(tracks[0].playlist_entry_id.as_deref(), Some("entry"));
    let requests = server.requests();
    assert_eq!(requests[0].path(), "/Playlists/p%201/Items");
    assert_eq!(asked(&requests[1], &["startIndex", "limit"]), ["50", "50"]);
}

#[test]
fn lists_playlists_and_favorites() {
    // Given a user with a playlist
    let server = serving(r#"{"Items":[{"Id":"p1","Name":"Road trip","ChildCount":4},{"Id":"x"}]}"#);
    let source = source(&server);

    // When collections are asked for
    let playlists = source.playlists().unwrap();
    let ids = source.favorite_ids().unwrap();
    let favorites = source.favorite_tracks().unwrap();

    // Then nameless items are skipped
    assert_eq!(
        playlists,
        [PlaylistSummary {
            id: "p1".to_owned(),
            name: "Road trip".to_owned(),
            track_count: 4
        }]
    );
    assert_eq!((ids, favorites.len()), (vec!["p1".to_owned()], 1));
    let requests = server.requests();
    assert_eq!(
        asked(&requests[0], &["userId", "includeItemTypes"]),
        ["user-1", "Playlist"]
    );
    assert_eq!(
        asked(&requests[1], &["isFavorite", "includeItemTypes"]),
        ["true", "Audio"]
    );
}

#[test]
fn changes_playlists_and_favorites() {
    // Given a server that accepts changes
    let server = serving(r#"{"Id":"new-1"}"#);
    let source = source(&server);
    let entry = Track {
        playlist_entry_id: Some("entry-1".to_owned()),
        ..Track::default()
    };

    // When each change is made
    let id = source.create_playlist("Mix").unwrap();
    source.add_to_playlist("p1", "t1").unwrap();
    source.remove_from_playlist("p1", &entry).unwrap();
    source.delete_playlist("p1").unwrap();
    source.set_favorite("t1", true).unwrap();
    source.set_favorite("t1", false).unwrap();

    // Then the server is told in its own words
    assert_eq!(id, "new-1");
    let requests = server.requests();
    let sent: Vec<_> = requests
        .iter()
        .map(|r| format!("{} {}", r.method, r.target))
        .collect();
    assert_eq!(
        sent,
        [
            "POST /Playlists",
            "POST /Playlists/p1/Items?ids=t1&userId=user-1",
            "DELETE /Playlists/p1/Items?entryIds=entry-1",
            "DELETE /Items/p1",
            "POST /UserFavoriteItems/t1?userId=user-1",
            "DELETE /UserFavoriteItems/t1?userId=user-1",
        ]
    );
    assert_eq!(
        requests[0].body,
        r#"{"MediaType":"Audio","Name":"Mix","UserId":"user-1"}"#
    );
}

#[test]
fn cannot_remove_a_track_that_has_no_place_in_the_playlist() {
    // Given a library track
    let server = serving("");

    // When it is removed from a playlist
    let answer = source(&server).remove_from_playlist("p1", &Track::default());

    // Then nothing is sent
    assert_eq!(answer, Err(SourceError::Unsupported));
    assert!(server.requests().is_empty());
}

#[test]
fn reports_a_heard_track_with_its_time() {
    // Given a server
    let server = serving("");

    // When a play is reported
    source(&server)
        .report_play("t1", 1_709_210_096_007)
        .unwrap();

    // Then the moment is sent as a date
    let request = &server.requests()[0];
    assert_eq!(request.path(), "/UserPlayedItems/t1");
    assert_eq!(
        asked(request, &["datePlayed"]),
        ["2024-02-29T12:34:56.007Z"]
    );
}

#[test]
fn dates_the_ends_of_years() {
    // Given the edges of the calendar
    let instants = [0, 946_684_799_999, 946_684_800_000];

    // When they are written
    let dates = instants.map(iso_instant);

    // Then days fall in the right year
    assert_eq!(
        dates,
        [
            "1970-01-01T00:00:00.000Z",
            "1999-12-31T23:59:59.999Z",
            "2000-01-01T00:00:00.000Z"
        ]
    );
}

#[test]
fn tells_a_refused_login_from_an_unreadable_answer() {
    use SourceError::{Unauthorized, UnexpectedResponse};
    // Given servers that refuse, break and talk nonsense
    let answers = [(401, ""), (500, ""), (200, "<html>")];

    // When tracks are asked for and a play is reported
    let errors = answers.map(|(status, body)| {
        let server = TestServer::answering(move |_| Canned::new(status, body));
        source(&server).tracks(&page(0, "")).unwrap_err()
    });
    let refused = TestServer::answering(|_| Canned::new(401, ""));
    let report = source(&refused).report_play("t1", 0);

    // Then each is named
    assert_eq!(
        errors,
        [Unauthorized, UnexpectedResponse, UnexpectedResponse]
    );
    assert_eq!(report, Err(Unauthorized));
}

fn track_with_lyrics(server: &TestServer) -> Track {
    Track {
        lyrics_uri: Some(format!("{}/Audio/t1/Lyrics", server.url())),
        ..Track::default()
    }
}

#[test]
fn reads_timed_lyrics_as_lrc() {
    // Given timed lyrics, in ticks
    let server = serving(r#"{"Lyrics":[{"Text":"First","Start":625000000},{"Text":"Untimed"}]}"#);

    // When they are asked for
    let lyrics = source(&server).lyrics(&track_with_lyrics(&server));

    // Then timed lines carry their moment
    assert_eq!(lyrics, Ok(Some("[01:02.500] First\nUntimed".to_owned())));
}

#[test]
fn has_no_lyrics_when_the_server_finds_none() {
    // Given a server without them, and a track that never had any
    let server = TestServer::answering(|_| Canned::new(404, ""));

    // When they are asked for
    let answers =
        [track_with_lyrics(&server), Track::default()].map(|track| source(&server).lyrics(&track));

    // Then neither is a failure
    assert_eq!(answers, [Ok(None), Ok(None)]);
}

#[test]
fn stops_reading_a_list_whose_pages_repeat() {
    // Given a server that answers every page with the same fifty songs
    let songs: Vec<String> = (0..50)
        .map(|index| format!(r#"{{"Id":"{index}","Name":"Song"}}"#))
        .collect();
    let body = format!(r#"{{"Items":[{}]}}"#, songs.join(","));
    let server = TestServer::answering(move |_| Canned::new(200, body.as_str()));

    // When a playlist is read
    let tracks = source(&server).playlist_tracks("p1").unwrap();

    // Then each song is there once, after the second page
    assert_eq!(tracks.len(), 50);
    assert_eq!(server.requests().len(), 2);
}

#[test]
fn asks_for_many_albums_a_few_at_a_time() {
    // Given an artist whose songs are on 150 albums
    let songs: Vec<String> = (0..150)
        .map(|index| format!(r#"{{"Id":"t{index}","Name":"Song","AlbumId":"album-{index}"}}"#))
        .collect();
    let body = format!(r#"{{"Items":[{}]}}"#, songs.join(","));
    let server = TestServer::answering(move |request| match request.query("Ids") {
        Some(_) => Canned::new(200, r#"{"Items":[{"Id":"album-1","Name":"Funk"}]}"#),
        None => Canned::new(200, body.as_str()),
    });

    // When the artist is opened
    source(&server).artist_detail("artist-1").unwrap();

    // Then no address holds more than a hundred of them
    let counts: Vec<_> = server
        .requests()
        .iter()
        .filter_map(|request| request.query("Ids"))
        .map(|ids| ids.split(',').count())
        .collect();
    assert_eq!(counts, [100, 50]);
}
