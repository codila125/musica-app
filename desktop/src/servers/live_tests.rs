//! The client against a real server. `bun run desktop:servers` starts one with made-up music and
//! runs these, which are only built with the `live-servers` feature.

use std::sync::Arc;

use super::{ConnectError, Connected, Credentials, connect, fetch_bytes};
use crate::music::{MusicSource, SortSelection, SourceKind, Track, TrackPage};

fn variable(name: &str) -> String {
    std::env::var(name).unwrap()
}

fn sign_in(password: String) -> Result<Connected, ConnectError> {
    let kind = match variable("MUSICA_TEST_SERVER").as_str() {
        "jellyfin" => SourceKind::Jellyfin,
        _ => SourceKind::Subsonic,
    };
    let credentials = Credentials {
        server_url: variable("MUSICA_TEST_ADDRESS"),
        username: "admin".to_owned(),
        password,
    };
    connect(kind, &credentials)
}

fn source() -> Arc<dyn MusicSource> {
    let connected = sign_in(variable("MUSICA_TEST_PASSWORD")).unwrap();
    connected.connection.source()
}

fn page(query: &str) -> TrackPage {
    TrackPage {
        offset: 0,
        limit: 50,
        query: query.to_owned(),
        sort: SortSelection::default(),
    }
}

fn song(source: &dyn MusicSource, title: &str) -> Track {
    source.tracks(&page(title)).unwrap().remove(0)
}

fn titles(tracks: &[Track]) -> Vec<&str> {
    tracks.iter().map(|track| track.title.as_str()).collect()
}

#[test]
fn refuses_a_wrong_password() {
    // Given a password that is not the listener's
    let password = variable("MUSICA_TEST_PASSWORD") + "?";

    // When they sign in
    let refused = sign_in(password);

    // Then they are told that it was the login
    let error = refused.map(|_| ()).unwrap_err();
    let is_login = matches!(
        error,
        ConnectError::InvalidCredentials | ConnectError::Refused(_)
    );
    assert!(is_login, "{error}");
}

#[test]
fn lists_and_finds_music() {
    // Given a server with two albums of three songs
    let source = source();

    // When the listener looks around
    let songs = source.tracks(&page("")).unwrap();
    let albums = source.albums(&page("")).unwrap();
    let artists = source.artists(&page("")).unwrap();
    let found = source.tracks(&page("harbour two")).unwrap();
    let in_album = source.album_tracks(&albums[0].id).unwrap();
    let artist = source.artist_detail(&artists[0].id).unwrap();

    // Then everything is there, in order
    assert_eq!(songs.len(), 6);
    let names: Vec<_> = albums.iter().map(|album| album.name.as_str()).collect();
    assert_eq!(names, ["Harbour", "Low Tide"]);
    let names: Vec<_> = artists.iter().map(|artist| artist.name.as_str()).collect();
    assert_eq!(names, ["Harbour Band", "Low Tide Band"]);
    assert_eq!(titles(&found), ["Harbour Two"]);
    assert_eq!(
        titles(&in_album),
        ["Harbour One", "Harbour Two", "Harbour Three"]
    );
    assert_eq!(artist.albums.len(), 1);
    assert_eq!(source.random_tracks(4).unwrap().len(), 4);
}

#[test]
fn streams_a_song_with_its_cover_and_lyrics() {
    // Given a song with a cover and lyrics
    let source = source();
    let track = song(&*source, "Harbour One");

    // When all of it is fetched
    let audio = fetch_bytes(&track.uri).unwrap();
    let cover = fetch_bytes(track.artwork_url.as_deref().unwrap()).unwrap();
    let lyrics = source.lyrics(&track).unwrap().unwrap();

    // Then it is what was put there
    assert!(audio.len() > 10_000, "{} bytes", audio.len());
    assert!(cover.len() > 100, "{} bytes", cover.len());
    assert!(lyrics.contains("The boats come home"), "{lyrics}");
    assert_eq!(track.duration_ms / 1000, 4);
}

#[test]
fn keeps_favorites() {
    // Given a song that is no favorite
    let source = source();
    let track = song(&*source, "Low Tide Two");
    assert_eq!(source.favorite_ids(), Ok(Vec::new()));

    // When it is liked
    source.set_favorite(&track.id, true).unwrap();
    let liked = source.favorite_tracks().unwrap();

    // Then it is the one favorite, until it is taken out
    assert_eq!(titles(&liked), ["Low Tide Two"]);
    source.set_favorite(&track.id, false).unwrap();
    assert_eq!(source.favorite_ids(), Ok(Vec::new()));
}

#[test]
fn keeps_playlists() {
    // Given a new playlist
    let source = source();
    let id = source.create_playlist("Évening & more").unwrap();
    let first = song(&*source, "Harbour One");
    let second = song(&*source, "Low Tide One");

    // When two songs are added and the first is taken out
    source.add_to_playlist(&id, &first.id).unwrap();
    source.add_to_playlist(&id, &second.id).unwrap();
    let both = source.playlist_tracks(&id).unwrap();
    source.remove_from_playlist(&id, &both[0]).unwrap();

    // Then the other is left, and the playlist goes when it is deleted
    assert_eq!(titles(&both), ["Harbour One", "Low Tide One"]);
    assert_eq!(
        titles(&source.playlist_tracks(&id).unwrap()),
        ["Low Tide One"]
    );
    assert_eq!(source.playlists().unwrap()[0].name, "Évening & more");
    source.delete_playlist(&id).unwrap();
    assert_eq!(source.playlists(), Ok(Vec::new()));
}

#[test]
fn takes_in_what_was_heard() {
    // Given a song
    let source = source();
    let track = song(&*source, "Low Tide One");

    // When it was heard
    let reported = source.report_play(&track.id, 1_790_000_000_000);

    // Then the server accepts it
    assert_eq!(reported, Ok(()));
}
