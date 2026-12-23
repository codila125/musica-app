use super::*;
use crate::platform::network::test_server::{Canned, Seen, TestServer};

pub fn jellyfin(server_url: &str) -> Connection {
    Connection::Jellyfin(JellyfinConnection {
        server_url: server_url.to_owned(),
        user_id: "user-1".to_owned(),
        token: "token-1".to_owned(),
        device_id: "device-1".to_owned(),
    })
}

pub fn subsonic(server_url: &str) -> Connection {
    Connection::Subsonic(SubsonicConnection {
        server_url: server_url.to_owned(),
        username: "ana".to_owned(),
        salt: "salt-1".to_owned(),
        token: "token-1".to_owned(),
    })
}

fn typed(server_url: &str) -> Credentials {
    Credentials {
        server_url: format!("{server_url}/"),
        username: "ana".to_owned(),
        password: "secret".to_owned(),
    }
}

fn jellyfin_server(request: &Seen) -> Canned {
    match request.path() {
        "/Users/AuthenticateByName" => {
            Canned::new(200, r#"{"AccessToken":"token-1","User":{"Id":"user-1"}}"#)
        }
        _ => Canned::new(200, r#"{"TotalRecordCount":42}"#),
    }
}

fn subsonic_server(request: &Seen) -> Canned {
    match request.path() {
        "/rest/ping.view" => Canned::new(200, r#"{"subsonic-response":{"status":"ok"}}"#),
        _ => Canned::new(
            200,
            r#"{"subsonic-response":{"status":"ok","scanStatus":{"count":42}}}"#,
        ),
    }
}

fn failure_of(kind: SourceKind, status: u16, body: &'static str) -> String {
    let server = TestServer::answering(move |_| Canned::new(status, body));
    connect(kind, &typed(&server.url()))
        .unwrap_err()
        .to_string()
}

#[test]
fn logs_in_to_jellyfin_and_counts_the_library() {
    // Given a Jellyfin server
    let server = TestServer::answering(jellyfin_server);

    // When the listener connects
    let connected = connect(SourceKind::Jellyfin, &typed(&server.url())).unwrap();

    // Then the token is kept, and the address without its slash
    assert_eq!(connected.track_count, 42);
    assert_eq!(connected.connection.server_url(), server.url());
    let login = &server.requests()[0];
    assert_eq!(login.method, "POST");
    assert_eq!(login.body, r#"{"Pw":"secret","Username":"ana"}"#);
    let header = login.header("authorization").unwrap();
    assert!(header.starts_with(r#"MediaBrowser Client="Musica", Device="Musica for "#));
    assert!(header.contains(r#"DeviceId="Musica-"#) && !header.contains("Token="));
}

#[test]
fn logs_in_to_subsonic_with_a_salted_token() {
    // Given a Subsonic server
    let server = TestServer::answering(subsonic_server);

    // When the listener connects
    let connected = connect(SourceKind::Subsonic, &typed(&server.url())).unwrap();

    // Then the password never travels, only its salted hash
    let Connection::Subsonic(kept) = &connected.connection else {
        panic!("a Subsonic login was expected");
    };
    assert_eq!(connected.track_count, 42);
    assert_eq!(kept.salt.len(), 16);
    assert_eq!(
        kept.token,
        format!("{:x}", md5::compute(format!("secret{}", kept.salt)))
    );
    assert!(
        server
            .requests()
            .iter()
            .all(|r| !r.target.contains("secret"))
    );
}

#[test]
fn keeps_no_password_and_prints_no_secret() {
    // Given what was typed and what is kept
    let connections = [jellyfin("https://host"), subsonic("https://host")];
    let credentials = typed("https://host");

    // When they are stored and printed
    let stored = serde_json::to_string(&connections).unwrap();
    let printed = format!("{connections:?} {credentials:?}");

    // Then stored logins read back, and prints hide secrets and addresses
    let read: [Connection; 2] = serde_json::from_str(&stored).unwrap();
    assert_eq!(read, connections);
    let secrets = ["secret", "token-1", "salt-1", "host"];
    assert!(!secrets.iter().any(|secret| printed.contains(secret)));
}

#[test]
fn explains_a_jellyfin_login_that_failed() {
    // Given the ways Jellyfin says no
    let answers = [(401, ""), (500, ""), (200, "{}"), (200, "<html>")];

    // When the listener connects
    let words = answers.map(|(status, body)| failure_of(SourceKind::Jellyfin, status, body));

    // Then each is worded as on the phone
    assert_eq!(
        words,
        [
            "Login failed. Check your username and password.",
            "Server returned 500. Check the server URL.",
            "Login failed. Check your username and password.",
            "Unexpected response from server.",
        ]
    );
}

#[test]
fn explains_a_subsonic_login_that_failed() {
    // Given the ways Subsonic says no
    let refusal = r#"{"subsonic-response":{"status":"failed","error":{"code":40,"message":"Wrong username or password"}}}"#;
    let wordless = r#"{"subsonic-response":{"status":"failed"}}"#;
    let answers = [(401, ""), (200, refusal), (200, wordless), (200, "{}")];

    // When the listener connects
    let words = answers.map(|(status, body)| failure_of(SourceKind::Subsonic, status, body));

    // Then the server's own words are used when it has some
    assert_eq!(
        words,
        [
            "Login failed. Check the server URL and your credentials.",
            "Wrong username or password",
            "Login failed.",
            "Unexpected response from server.",
        ]
    );
}

#[test]
fn says_when_the_library_cannot_be_counted() {
    // Given servers that log in but send no count
    let server = TestServer::answering(|request| match request.path() {
        "/rest/getScanStatus.view" => Canned::new(200, r#"{"subsonic-response":{}}"#),
        _ => Canned::new(200, r#"{"Items":[]}"#),
    });

    // When stored logins are checked
    let answers = [
        reconnect(&jellyfin(&server.url())),
        reconnect(&subsonic(&server.url())),
    ];

    // Then both say so
    assert_eq!(
        answers,
        [const { Err(ConnectError::TrackCountUnavailable) }; 2]
    );
}

#[test]
fn says_when_a_stored_login_stopped_working() {
    use ConnectError::{InvalidSession, Unreachable};
    // Given a server that no longer accepts it, and one that is gone
    let server = TestServer::answering(|_| Canned::new(401, ""));
    let gone = TestServer::answering(|_| Canned::new(200, "")).url();

    // When the logins are checked
    let answers = [
        reconnect(&jellyfin(&server.url())),
        reconnect(&subsonic(&server.url())),
        reconnect(&jellyfin(&gone)),
    ];

    // Then the session is invalid, or the server unreachable
    assert_eq!(
        answers,
        [Err(InvalidSession), Err(InvalidSession), Err(Unreachable)]
    );
}

#[test]
fn keeps_a_stored_login_while_the_server_starts() {
    // Given a server that is still starting, behind a proxy that answers for it
    let server = TestServer::answering(|_| Canned::new(503, ""));

    // When the logins are checked
    let answers = [jellyfin(&server.url()), subsonic(&server.url())].map(|it| reconnect(&it));

    // Then the server is to blame and not the login
    let blamed = Err(ConnectError::ServerStatus(503));
    assert_eq!(answers, [blamed.clone(), blamed]);
}

#[test]
fn refuses_a_bad_address_before_asking_anyone() {
    // Given an address with a password in it
    let credentials = Credentials {
        server_url: "https://ana:secret@music.example.com".to_owned(),
        ..Credentials::default()
    };

    // When the listener connects
    let answer = connect(SourceKind::Jellyfin, &credentials);

    // Then the address is explained
    assert_eq!(
        answer,
        Err(ConnectError::Address(AddressError::EmbeddedCredentials))
    );
}

#[test]
fn knows_which_tracks_stream_from_its_server() {
    // Given tracks from this server, another, and this computer
    let connection = subsonic("https://music.example.com/navidrome");
    let track = |uri: &str| Track {
        uri: uri.to_owned(),
        ..Track::default()
    };

    // When each is checked
    let served = [
        "https://music.example.com/navidrome/rest/stream.view?id=1",
        "https://music.example.com/navidrome-2/rest/stream.view?id=1",
        "file:///music/a.mp3",
    ]
    .map(|uri| connection.serves(&track(uri)));

    // Then only its own is
    assert_eq!(served, [true, false, false]);
}
