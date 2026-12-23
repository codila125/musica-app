//! Playing, pausing, seeking, and following the engine.

use super::*;

#[test]
fn plays_a_clicked_song_and_offers_the_one_after_it() {
    // Given a page with two songs
    let mut stage = Stage::new();
    stage.register(&["a", "b"], PlaybackMode::Normal);

    // When the first is clicked
    stage.click("a");

    // Then the engine plays it at full volume and knows what follows
    let next = AudioItem {
        track_id: "b".to_owned(),
        uri: track("b").uri,
    };
    assert_eq!(
        stage.engine.take_calls(),
        [
            EngineCall::SetVolume(1.0),
            load("a", 0.0, PlaybackStart::Playing),
            EngineCall::SetNext(Some(next)),
        ]
    );
    assert!(stage.player.is_playing());
    assert_eq!(stage.player.origin(), Some(&SONGS));
}

#[test]
fn shows_the_listed_length_until_the_engine_knows_better() {
    // Given a song that just started
    let mut stage = Stage::playing(&["a"], "a");
    let listed = stage.player.progress(stage.now);

    // When the engine reports its real length
    stage.event(AudioEvent::Position {
        seconds: 0.5,
        duration: Some(201.5),
    });

    // Then that one is shown
    assert_eq!(
        listed,
        Progress {
            position_seconds: 0.0,
            duration_seconds: 200.0
        }
    );
    let known = stage.player.progress(stage.now);
    assert_eq!(
        known,
        Progress {
            position_seconds: 0.5,
            duration_seconds: 201.5
        }
    );
}

#[test]
fn pauses_and_resumes_the_song_that_is_clicked_again() {
    // Given a song playing
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When it is clicked twice
    stage.click("a");
    let was_playing = stage.player.is_playing();
    stage.click("a");

    // Then it pauses and resumes without loading again
    assert!(!was_playing);
    assert!(stage.player.is_playing());
    assert_eq!(
        stage.engine.take_calls(),
        [EngineCall::Pause, EngineCall::Play]
    );
}

#[test]
fn holds_the_position_while_paused_and_while_data_is_missing() {
    // Given a song at 42 seconds
    let mut stage = Stage::playing(&["a"], "a");
    stage.reach(42.0);

    // When it waits for data for a while, then is paused for a while
    stage.event(AudioEvent::Buffering(true));
    let is_buffering = stage.player.is_buffering();
    stage.wait(3.0);
    stage.event(AudioEvent::Buffering(false));
    stage.player.pause(stage.now);
    stage.wait(3.0);

    // Then the position did not move
    assert!(is_buffering && !stage.player.is_buffering());
    assert!((stage.position() - 42.0).abs() < 1e-9);
}

#[test]
fn seeks_within_the_song() {
    // Given a song at 42 seconds
    let mut stage = Stage::playing(&["a"], "a");
    stage.reach(42.0);

    // When the listener seeks to 100 seconds, then past the end
    stage.player.seek(100.0, stage.now);
    let after_seek = stage.position();
    stage.player.seek(999.0, stage.now);

    // Then the position follows at once and never leaves the song
    assert!((after_seek - 100.0).abs() < 1e-9);
    assert_eq!(
        stage.engine.take_calls(),
        [EngineCall::Seek(100.0), EngineCall::Seek(200.0)]
    );
}

#[test]
fn goes_to_the_next_and_the_previous_song() {
    // Given the first of two songs, well past its start
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When Next and later Previous are pressed
    stage.player.next(stage.now);
    let after_next = stage.current().map(str::to_owned);
    stage.reach(60.0);
    stage.player.previous(stage.now);

    // Then playback moves forward, and straight back like on the phone
    assert_eq!(after_next.as_deref(), Some("b"));
    assert_eq!(stage.current(), Some("a"));
    assert!(!stage.player.has_previous());
}

#[test]
fn does_nothing_on_previous_at_the_first_song() {
    // Given the first song
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When Previous is pressed
    stage.player.previous(stage.now);

    // Then it plays on
    assert_eq!(stage.engine.take_calls(), []);
}

#[test]
fn follows_the_engine_to_the_next_song() {
    // Given the first of three songs near its end
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage.reach(199.9);

    // When the engine moves on by itself
    stage.engine.take_calls();
    stage.advanced("b");

    // Then the next song is current from its start and the one after it is offered
    assert_eq!(stage.current(), Some("b"));
    assert!(stage.position() < 1e-9);
    assert_eq!(stage.next_uri(), stream("c"));
    assert_eq!(stage.engine.take_calls().len(), 1);
}

#[test]
fn ignores_an_advance_from_before_the_last_load() {
    // Given the listener pressed Next while the engine moved on to the same song
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage.player.next(stage.now);
    stage.engine.take_calls();

    // When the engine's older report arrives
    stage.advanced("b");

    // Then nothing is skipped
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(stage.engine.take_calls(), []);
}

#[test]
fn stays_with_the_engine_when_a_queue_change_came_too_late() {
    // Given c lined up next just after the engine moved on to b
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage.player.play_next(&track("c"));

    // When the engine's report arrives
    stage.advanced("b");

    // Then the song that is heard is the one that is shown, and a new round follows it
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(stage.next_uri(), stream("a"));
}

#[test]
fn skips_a_song_removed_just_as_it_started() {
    // Given b removed just after the engine moved on to it
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage.player.remove_upcoming("b");

    // When the engine's report arrives
    stage.advanced("b");

    // Then the song after it plays instead
    assert_eq!(stage.current(), Some("c"));
}

#[test]
fn plays_a_song_that_was_lined_up_after_the_engine_had_ended() {
    // Given the only song, and another lined up in its last moment
    let mut stage = Stage::playing(&["a"], "a");
    stage.player.play_next(&track("x"));

    // When the engine reports the end, twice
    stage.finished("a");
    stage.finished("a");

    // Then the other song plays, once
    assert_eq!(stage.current(), Some("x"));
    assert!(stage.player.is_playing());
}

#[test]
fn ends_after_the_only_song_and_starts_it_over_on_play() {
    // Given the only song of a page
    let mut stage = Stage::playing(&["a"], "a");

    // When it finishes and the listener presses play
    stage.finished("a");
    let (status, position) = (stage.player.status(), stage.position());
    stage.engine.take_calls();
    stage.player.toggle(stage.now);

    // Then it stood at its end and plays from the start again
    assert_eq!(status, Some(PlaybackStatus::Ended));
    assert!((position - 200.0).abs() < 1e-9);
    let calls = stage.engine.take_calls();
    assert_eq!(calls.first(), Some(&load("a", 0.0, PlaybackStart::Playing)));
}

#[test]
fn can_be_wound_back_after_the_end() {
    // Given the only song, ended
    let mut stage = Stage::playing(&["a"], "a");
    stage.finished("a");
    stage.engine.take_calls();

    // When the listener seeks back
    stage.player.seek(50.0, stage.now);

    // Then the song waits there
    let calls = stage.engine.take_calls();
    assert_eq!(calls.first(), Some(&load("a", 50.0, PlaybackStart::Paused)));
    assert_eq!(stage.player.status(), Some(PlaybackStatus::Paused));
}

#[test]
fn keeps_a_failed_song_where_it_stopped() {
    // Given a song at 42 seconds
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage.reach(42.0);

    // When the connection drops
    stage.failed("a", PlaybackFailure::Unreachable);
    stage.wait(9.0);

    // Then it stays current at 42 seconds, with the reason
    assert_eq!(stage.player.failure(), Some(PlaybackFailure::Unreachable));
    assert_eq!(stage.current(), Some("a"));
    assert!(!stage.player.is_playing());
    assert!((stage.position() - 42.0).abs() < 1e-9);
}

#[test]
fn retries_a_failed_song_from_where_it_stopped_every_time() {
    // Given a song that failed at 42 seconds, and again on retry
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage.reach(42.0);
    stage.failed("a", PlaybackFailure::Unreachable);
    stage.player.toggle(stage.now);
    stage.failed("a", PlaybackFailure::Unreachable);
    stage.engine.take_calls();

    // When the listener presses play once more
    stage.player.toggle(stage.now);

    // Then it loads again at 42 seconds, with its next song
    let calls = stage.engine.take_calls();
    assert_eq!(
        calls.first(),
        Some(&load("a", 42.0, PlaybackStart::Playing))
    );
    assert_eq!(stage.player.failure(), None);
    assert_eq!(calls.len(), 2);
}

#[test]
fn leaves_the_engine_alone_when_the_queue_changes_after_a_failure() {
    // Given a song that failed
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage.failed("a", PlaybackFailure::Unplayable);
    stage.engine.take_calls();

    // When an upcoming song is removed, then Next is pressed
    stage.player.remove_upcoming("b");
    let after_removal = stage.engine.take_calls();
    stage.player.next(stage.now);

    // Then nothing was loaded for the first, and the next song plays for the second
    assert_eq!(after_removal, []);
    assert_eq!(stage.current(), Some("c"));
    assert_eq!(stage.player.failure(), None);
}

#[test]
fn ignores_a_failure_of_another_song() {
    // Given a song playing
    let mut stage = Stage::playing(&["a", "b"], "b");

    // When a failure of a song that is gone arrives
    stage.failed("a", PlaybackFailure::Unreachable);

    // Then playback goes on
    assert!(stage.player.is_playing());
}

#[test]
fn repeats_the_current_song() {
    // Given a song set to repeat
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage.player.set_mode(&SONGS, PlaybackMode::Repeat);
    let offered = stage.next_uri();

    // When the engine goes round
    stage.reach(199.0);
    stage.advanced("a");

    // Then the same song is at its start and will come again
    assert_eq!(offered, stream("a"));
    assert_eq!(stage.current(), Some("a"));
    assert!(stage.position() < 1e-9);
    assert_eq!(stage.next_uri(), stream("a"));
}

#[test]
fn goes_on_to_the_next_song_after_repeat_is_turned_off() {
    // Given a song set to repeat
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage.player.set_mode(&SONGS, PlaybackMode::Repeat);

    // When repeat is turned off
    stage.player.set_mode(&SONGS, PlaybackMode::Normal);

    // Then the next song follows
    assert_eq!(stage.next_uri(), stream("b"));
}

#[test]
fn pressing_next_leaves_a_repeating_song() {
    // Given a song set to repeat
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage.player.set_mode(&SONGS, PlaybackMode::Repeat);

    // When Next is pressed
    stage.player.next(stage.now);

    // Then the next song plays, and repeats
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(stage.next_uri(), stream("b"));
}

#[test]
fn does_nothing_while_no_song_is_loaded() {
    // Given a player that has not played yet
    let mut stage = Stage::new();

    // When everything is pressed
    stage.player.toggle(stage.now);
    stage.player.next(stage.now);
    stage.player.previous(stage.now);
    stage.player.seek(4.0, stage.now);
    stage.player.play_next(&track("a"));

    // Then the engine hears nothing but its volume
    let calls = stage.engine.take_calls();
    assert!(
        calls
            .iter()
            .all(|call| matches!(call, EngineCall::SetVolume(_)))
    );
    assert_eq!(stage.player.status(), None);
}
