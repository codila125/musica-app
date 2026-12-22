use rune::Tx;

use super::form::Creation;
use super::{Deletion, Question};
use crate::music::SourceError;
use crate::state::testing::{Bench, FakeSource};
use crate::ui::field::FieldState;
use crate::ui::overlay::Place;

fn a_bench() -> Bench {
    Bench::with_source(FakeSource::default().with_playlist("mix", "Morning"))
}

fn ask_to_delete(bench: &mut Bench) {
    bench.state.open_playlist_menu("mix", Place::Centred);
    bench.state.ask_to_delete();
    bench.state.delete_asked_playlist();
    bench.settle();
}

#[test]
fn creates_a_playlist_and_closes_the_form() {
    // Given the form with a name typed in it
    let mut bench = a_bench();
    bench.state.ask_new_playlist(&mut Tx::default());
    bench.state.playlists.form.name = FieldState::new(" Evening ");

    // When it is created
    bench
        .state
        .create_named_playlist(super::State::close_playlist_question);
    bench.settle();

    // Then the form is closed and empty, and the playlist is in the list
    assert!(matches!(bench.state.playlists.open, Question::Closed));
    assert_eq!(bench.state.playlists.form.name.text(), "");
    let names = bench.state.collections.playlists().iter();
    assert_eq!(
        names.filter(|playlist| playlist.name == "Evening").count(),
        1
    );
}

#[test]
fn keeps_the_name_when_a_playlist_cannot_be_created() {
    // Given the form of a server that does not answer
    let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));
    bench.state.ask_new_playlist(&mut Tx::default());
    bench.state.playlists.form.name = FieldState::new("Evening");

    // When it is created
    bench
        .state
        .create_named_playlist(super::State::close_playlist_question);
    bench.settle();

    // Then the form stays with the name, to try again
    assert_eq!(bench.state.playlists.form.creation, Creation::Failed);
    assert_eq!(bench.state.playlists.form.name.text(), "Evening");
}

#[test]
fn closes_the_page_of_a_playlist_that_is_deleted() {
    // Given a playlist that is open
    let mut bench = a_bench();
    bench.state.open_playlist("mix");
    bench.settle();
    assert!(bench.state.navigation.route().is_some());

    // When it is deleted
    ask_to_delete(&mut bench);

    // Then its page and the question are closed
    assert_eq!(bench.state.navigation.route(), None);
    assert!(matches!(bench.state.playlists.open, Question::Closed));
}

#[test]
fn asks_again_when_a_playlist_could_not_be_deleted() {
    // Given a question about a playlist on a server that stopped answering
    let mut bench = Bench::with_source(FakeSource::failing(SourceError::Unreachable));
    let playlist = crate::music::PlaylistSummary {
        id: "mix".to_owned(),
        name: "Morning".to_owned(),
        track_count: 0,
    };
    bench.state.playlists.open = Question::Deleting(playlist, Deletion::Asked);

    // When the listener confirms
    bench.state.delete_asked_playlist();
    bench.settle();

    // Then the question stays, and says that it failed
    let question = &bench.state.playlists.open;
    assert!(matches!(question, Question::Deleting(_, Deletion::Failed)));
}
