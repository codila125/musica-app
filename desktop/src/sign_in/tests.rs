use std::sync::atomic::{AtomicUsize, Ordering};

use super::*;
use crate::state::testing::{Bench, jellyfin};

#[expect(clippy::unnecessary_wraps, reason = "stands in for a real login")]
fn accept(_: SourceKind, _: &Credentials) -> Result<Connected, ConnectError> {
    Ok(Connected {
        connection: jellyfin(),
        track_count: 7,
    })
}

fn refuse(_: SourceKind, _: &Credentials) -> Result<Connected, ConnectError> {
    Err(ConnectError::InvalidCredentials)
}

/// An open Jellyfin dialog, filled in.
fn typed(address: &str, connector: Connector) -> Bench {
    let mut bench = Bench::new();
    bench.state.sign_in.connect = connector;
    bench.state.open_sign_in(SourceKind::Jellyfin);
    let form = bench.state.sign_in.form.as_mut().expect("open");
    form.address = FieldState::new(address);
    form.username = FieldState::new("ada");
    form.password = FieldState::new("secret");
    bench
}

fn step(bench: &Bench) -> Option<Step> {
    bench
        .state
        .sign_in
        .form
        .as_ref()
        .map(|form| form.step.clone())
}

fn submit(bench: &mut Bench) {
    bench.state.submit_sign_in(&mut Tx::default());
}

#[test]
fn adds_the_server_and_closes_after_signing_in() {
    // Given a filled-in dialog for a server that accepts the login
    let mut bench = typed("https://music.example.com", accept);

    // When it is submitted
    submit(&mut bench);
    bench.settle();

    // Then the server is open, counted, and the dialog gone
    assert!(bench.state.sign_in.form.is_none());
    assert_eq!(
        bench.state.sources.active_kind(),
        Some(SourceKind::Jellyfin)
    );
    assert_eq!(
        bench.state.settings.servers.get(&SourceKind::Jellyfin),
        Some(&ServerCheck::Ready(7))
    );
}

#[test]
fn says_why_a_login_failed() {
    // Given a server that turns the login down
    let mut bench = typed("https://music.example.com", refuse);

    // When it is submitted
    submit(&mut bench);
    bench.settle();

    // Then the dialog stays with the reason
    assert_eq!(
        step(&bench),
        Some(Step::Failed(ConnectError::InvalidCredentials))
    );
}

#[test]
fn warns_before_sending_a_login_in_the_clear() {
    // Given a plain HTTP address on the internet
    static TRIES: AtomicUsize = AtomicUsize::new(0);
    let mut bench = typed("http://music.example.com", |kind, credentials| {
        TRIES.fetch_add(1, Ordering::Relaxed);
        accept(kind, credentials)
    });

    // When it is submitted once, then again
    submit(&mut bench);
    bench.settle();
    let after_first = (TRIES.load(Ordering::Relaxed), step(&bench));
    submit(&mut bench);
    bench.settle();

    // Then the login is only sent the second time
    let warned = Step::Confirming("http://music.example.com".to_owned());
    assert_eq!(after_first, (0, Some(warned)));
    assert_eq!(TRIES.load(Ordering::Relaxed), 1);
}

#[test]
fn warns_again_when_the_address_changes() {
    // Given a warning about one address
    let mut bench = typed("http://music.example.com", accept);
    submit(&mut bench);

    // When the listener types another
    let form = bench.state.sign_in.form.as_mut().expect("open");
    form.address = FieldState::new("http://other.example.com");

    // Then the old warning no longer stands
    assert!(!form.is_confirming());
}

#[test]
fn refuses_an_address_it_cannot_use() {
    // Given an address with another scheme
    let mut bench = typed("ftp://music.example.com", accept);

    // When it is submitted
    submit(&mut bench);

    // Then nothing is sent and the reason is shown
    assert!(matches!(
        step(&bench),
        Some(Step::Failed(ConnectError::Address(_)))
    ));
}

#[test]
fn drops_the_answer_for_a_closed_dialog() {
    // Given a sign-in under way
    let mut bench = typed("https://music.example.com", accept);
    submit(&mut bench);

    // When the dialog closes before the answer
    bench.state.close_sign_in();
    bench.settle();

    // Then nothing is added
    assert!(bench.state.sources.active().is_none());
}

#[test]
fn never_prints_the_password() {
    // Given a filled-in dialog
    let bench = typed("https://music.example.com", accept);

    // When the state is printed for a log
    let printed = format!("{:?}", bench.state.sign_in);

    // Then the password is not in it
    assert!(!printed.contains("secret"));
}

#[test]
fn writes_over_the_password_when_the_dialog_closes() {
    // Given a typed password
    let mut field = FieldState::new("secret");

    // When it is wiped
    wipe(&mut field);

    // Then nothing of it is left in the field
    assert_eq!(field.text(), "");
}
