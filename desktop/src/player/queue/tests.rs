use super::*;
use crate::player::test_support::{ids, tracks};

/// Keeps the original order.
fn pick_last() -> PickIndex {
    Box::new(|bound| bound - 1)
}

/// Reorders in a known way: a, b, c becomes b, c, a.
fn pick_first() -> PickIndex {
    Box::new(|_| 0)
}

fn shared(ids: &[&str]) -> Tracks {
    tracks(ids).into_iter().map(Arc::new).collect()
}

fn queue(ids: &[&str]) -> Queue {
    Queue::new(shared(ids), PlaybackMode::Normal, &mut pick_last())
}

fn song(id: &str) -> Arc<Track> {
    Arc::new(crate::player::test_support::track(id))
}

fn id_of(track: Option<Arc<Track>>) -> Option<String> {
    track.map(|track| track.id.clone())
}

#[test]
fn cycles_through_the_modes() {
    // Given normal playback
    let normal = PlaybackMode::Normal;

    // When the mode button is pressed three times
    let shuffle = normal.cycled();
    let repeat = shuffle.cycled();
    let again = repeat.cycled();

    // Then it goes through shuffle and repeat and back
    assert_eq!(
        [shuffle, repeat, again],
        [PlaybackMode::Shuffle, PlaybackMode::Repeat, normal]
    );
}

#[test]
fn steps_to_the_tracks_around_the_current_one() {
    // Given a queue with its middle track playing
    let mut queue = queue(&["a", "b", "c"]);

    // When its neighbours are read
    let previous = queue.previous("b").map(Arc::clone);
    let next = queue.next("b", &mut pick_last());

    // Then they are the tracks before and after it
    assert_eq!(id_of(previous).as_deref(), Some("a"));
    assert_eq!(id_of(next).as_deref(), Some("c"));
}

#[test]
fn has_nothing_before_the_first_track() {
    // Given a queue on its first track
    let queue = queue(&["a", "b"]);

    // When stepping back
    let previous = queue.previous("a");

    // Then there is nothing to play
    assert_eq!(previous, None);
}

#[test]
fn has_nothing_around_a_track_it_does_not_hold() {
    // Given a queue
    let mut queue = queue(&["a", "b"]);

    // When asked about a track that is gone
    let next = queue.next("gone", &mut pick_last());

    // Then there is nothing before or after it
    assert_eq!(next, None);
    assert_eq!(queue.previous("gone"), None);
    assert!(!queue.has_next("gone"));
    assert_eq!(queue.upcoming("gone"), []);
}

#[test]
fn follows_the_last_track_with_a_shuffled_round_of_the_others() {
    // Given a queue on its last track
    let mut queue = queue(&["a", "b", "c"]);

    // When playback steps off it
    let next = queue.advance("c", &mut pick_first());

    // Then the others follow, the one heard longest ago first, and the last one is still behind
    assert_eq!(id_of(next).as_deref(), Some("a"));
    assert_eq!(ids(queue.order()), ["c", "a", "b"]);
}

#[test]
fn plays_the_round_it_announced() {
    // Given a last track whose next one was already announced
    let mut queue = queue(&["a", "b", "c"]);
    let announced = queue.next("c", &mut pick_first());

    // When playback steps off it with other luck
    let played = queue.advance("c", &mut pick_last());

    // Then the announced track plays
    assert_eq!(played, announced);
}

#[test]
fn keeps_the_queue_while_tracks_are_upcoming() {
    // Given a queue with a track after the current one
    let mut queue = queue(&["a", "b"]);

    // When playback steps forward
    queue.advance("a", &mut pick_first());

    // Then the order stays
    assert_eq!(ids(queue.order()), ["a", "b"]);
}

#[test]
fn has_nothing_after_the_only_track() {
    // Given a single-track queue
    let mut queue = queue(&["a"]);

    // When playback steps forward
    let next = queue.advance("a", &mut pick_first());

    // Then there is no round to play and the order stays
    assert_eq!(next, None);
    assert!(!queue.has_next("a"));
    assert_eq!(ids(queue.order()), ["a"]);
}

#[test]
fn plays_a_song_once_that_the_page_lists_twice() {
    // Given a playlist with a song in it twice
    let mut queue = queue(&["a", "b", "a", "c"]);

    // When playback steps off the track before the repetition
    let next = queue.next("b", &mut pick_last());

    // Then it goes on instead of going in circles
    assert_eq!(id_of(next).as_deref(), Some("c"));
}

#[test]
fn lines_an_upcoming_track_up_next() {
    // Given a queue with the first track playing
    let mut queue = queue(&["a", "b", "c", "d"]);

    // When d is marked to play next
    queue.play_next("a", song("d"));

    // Then it follows the current track and the rest keep their order
    assert_eq!(ids(queue.order()), ["a", "d", "b", "c"]);
}

#[test]
fn lines_a_played_track_up_next() {
    // Given a queue with track c playing
    let mut queue = queue(&["a", "b", "c", "d"]);

    // When a is marked to play next
    queue.play_next("c", song("a"));

    // Then it follows the current track
    assert_eq!(ids(queue.order()), ["b", "c", "a", "d"]);
}

#[test]
fn lines_up_a_track_from_elsewhere() {
    // Given a queue with the first track playing
    let mut queue = queue(&["a", "b"]);

    // When tracks it does not hold are lined up next and last
    queue.play_next("a", song("x"));
    queue.play_last("a", song("y"));

    // Then they join the queue
    assert_eq!(ids(queue.order()), ["a", "x", "b", "y"]);
}

#[test]
fn never_lines_up_the_current_track_or_follows_a_missing_one() {
    // Given a queue
    let mut queue = queue(&["a", "b", "c"]);

    // When the current track is lined up, and something after a track that is gone
    queue.play_next("b", song("b"));
    queue.play_last("gone", song("a"));

    // Then the order stays
    assert_eq!(ids(queue.order()), ["a", "b", "c"]);
}

#[test]
fn removes_only_upcoming_tracks() {
    // Given a queue with b playing
    let mut queue = queue(&["a", "b", "c", "d"]);

    // When a played, the current and an upcoming track are removed
    queue.remove_upcoming("b", "a");
    queue.remove_upcoming("b", "b");
    queue.remove_upcoming("b", "c");

    // Then only the upcoming one is gone
    assert_eq!(ids(queue.order()), ["a", "b", "d"]);
}

#[test]
fn moves_an_upcoming_track() {
    // Given a queue with the first track playing
    let mut queue = queue(&["a", "b", "c", "d"]);

    // When d moves to the start of Up Next, then to its end
    queue.move_upcoming("a", "d", 0);
    let first = ids(queue.order()).join("");
    queue.move_upcoming("a", "d", 2);

    // Then the remaining tracks keep their order around it
    assert_eq!(first, "adbc");
    assert_eq!(ids(queue.order()), ["a", "b", "c", "d"]);
}

#[test]
fn ignores_a_move_it_cannot_make() {
    // Given a queue with c playing
    let mut queue = queue(&["a", "b", "c", "d", "e"]);

    // When a played track moves, and an upcoming one moves past the end
    queue.move_upcoming("c", "a", 0);
    queue.move_upcoming("c", "d", 2);

    // Then the order stays
    assert_eq!(ids(queue.order()), ["a", "b", "c", "d", "e"]);
}

#[test]
fn shuffles_and_restores_the_order_with_the_mode() {
    // Given a queue in its page's order
    let mut queue = queue(&["a", "b", "c"]);

    // When shuffle turns on, then off
    queue.set_mode(PlaybackMode::Shuffle, None, &mut pick_first());
    let shuffled = ids(queue.order()).join("");
    queue.set_mode(PlaybackMode::Normal, None, &mut pick_first());

    // Then the tracks are shuffled, and back in order
    assert_eq!(shuffled, "bca");
    assert_eq!(ids(queue.order()), ["a", "b", "c"]);
}

#[test]
fn keeps_songs_of_other_pages_when_the_mode_changes() {
    // Given a queue with a song from another page lined up behind the playing one
    let mut queue = queue(&["a", "b", "c"]);
    queue.play_next("a", song("x"));

    // When shuffle turns on, then off
    queue.set_mode(PlaybackMode::Shuffle, Some("a"), &mut pick_last());
    let shuffled = ids(queue.order()).join("");
    queue.set_mode(PlaybackMode::Normal, Some("a"), &mut pick_last());

    // Then it still comes right after the playing one
    assert_eq!(shuffled, "axbc");
    assert_eq!(ids(queue.order()), ["a", "x", "b", "c"]);
}

#[test]
fn keeps_what_is_lined_up_when_the_same_list_comes_again() {
    // Given a queue the listener changed
    let mut queue = queue(&["a", "b", "c"]);
    queue.play_next("a", song("c"));

    // When its page registers the same list
    queue.update(shared(&["a", "b", "c"]), Some("a"), &mut pick_last());

    // Then the change stays
    assert_eq!(ids(queue.order()), ["a", "c", "b"]);
}

#[test]
fn appends_the_next_page_of_a_list() {
    // Given a queue the listener changed
    let mut queue = queue(&["a", "b", "c"]);
    queue.play_next("a", song("c"));

    // When its page has loaded more songs
    queue.update(shared(&["a", "b", "c", "d"]), Some("a"), &mut pick_last());

    // Then they follow what is lined up
    assert_eq!(ids(queue.order()), ["a", "c", "b", "d"]);
}

#[test]
fn follows_a_new_order_of_the_page() {
    // Given a queue with a playing
    let mut queue = queue(&["a", "b", "c"]);

    // When its page sorts the songs the other way
    queue.update(shared(&["c", "b", "a"]), Some("b"), &mut pick_last());

    // Then playback goes on in that order
    assert_eq!(ids(queue.upcoming("b")), ["a"]);
}

#[test]
fn keeps_playing_the_old_list_when_a_search_hides_the_song() {
    // Given a queue with a playing
    let mut queue = queue(&["a", "b", "c"]);

    // When a search leaves only c on the page
    queue.update(shared(&["c"]), Some("a"), &mut pick_last());
    let during_search = ids(queue.upcoming("a")).join("");
    queue.start_from("c", Some("a"), &mut pick_last());

    // Then the old list plays on until a found song is picked
    assert_eq!(during_search, "bc");
    assert_eq!(ids(queue.order()), ["c"]);
}

#[test]
fn keeps_songs_that_were_just_heard_for_the_end_of_a_new_round() {
    // Given a queue of six songs on its last one
    let mut queue = queue(&["a", "b", "c", "d", "e", "f"]);

    // When a new round follows with luck that reorders it
    queue.advance("f", &mut pick_first());

    // Then the first songs of the last round come before its later ones
    assert_eq!(ids(queue.order()), ["f", "b", "c", "a", "e", "d"]);
}

#[test]
fn plays_every_song_after_the_one_that_plays_when_shuffle_turns_on() {
    // Given a queue with its last song playing
    let mut queue = queue(&["a", "b", "c", "d"]);

    // When shuffle turns on, with luck that keeps the order
    queue.set_mode(PlaybackMode::Shuffle, Some("d"), &mut pick_last());

    // Then all the others are still to come
    assert_eq!(ids(queue.upcoming("d")), ["a", "b", "c"]);
}

#[test]
fn plays_every_other_song_after_the_one_picked_in_a_shuffled_queue() {
    // Given a shuffled queue nothing plays from yet
    let mut queue = Queue::new(
        shared(&["a", "b", "c", "d"]),
        PlaybackMode::Shuffle,
        &mut pick_last(),
    );

    // When its last song is picked
    queue.start_from("d", None, &mut pick_last());

    // Then all the others are still to come
    assert_eq!(ids(queue.upcoming("d")), ["a", "b", "c"]);
}

#[test]
fn skips_no_song_when_another_is_picked_in_a_shuffled_queue() {
    // Given a shuffled queue on its second song
    let mut queue = Queue::new(
        shared(&["a", "b", "c", "d"]),
        PlaybackMode::Shuffle,
        &mut pick_last(),
    );

    // When its last song is picked
    queue.start_from("d", Some("b"), &mut pick_last());

    // Then the song between them still follows, and those heard stay behind
    assert_eq!(ids(queue.order()), ["a", "b", "d", "c"]);
}

#[test]
fn keeps_songs_of_other_pages_when_the_page_has_a_new_list() {
    // Given a queue with a song from another page lined up
    let mut queue = queue(&["a", "b", "c"]);
    queue.play_next("a", song("x"));

    // When the page sorts its songs the other way
    queue.update(shared(&["c", "a", "b"]), Some("a"), &mut pick_last());

    // Then that song still follows the playing one
    assert_eq!(ids(queue.order()), ["c", "a", "x", "b"]);
}
