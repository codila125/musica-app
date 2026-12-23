//! Volume, the sleep timer, the saved session and counted plays.

use super::*;

fn volumes(stage: &Stage) -> Vec<f32> {
    let calls = stage.engine.take_calls();
    calls
        .iter()
        .filter_map(|call| match call {
            EngineCall::SetVolume(volume) => Some(*volume),
            _ => None,
        })
        .collect()
}

fn session(track_id: &str, position_seconds: f64) -> PlaybackSession {
    PlaybackSession {
        origin: SONGS,
        track_id: track_id.to_owned(),
        position_seconds,
    }
}

#[test]
fn turns_a_loud_song_down_before_it_sounds() {
    // Given a page with a song 20 dB too loud
    let mut stage = Stage::new();
    let loud = Track {
        gain_db: Some(-20.0),
        ..track("loud")
    };

    // When it is played, then normalization is turned off
    stage.player.toggle_track(&loud, &SONGS, stage.now);
    let first = stage.engine.take_calls().into_iter().next();
    stage.player.set_normalizing(false);

    // Then it starts quiet and gets its full volume back
    assert_eq!(first, Some(EngineCall::SetVolume(0.1)));
    assert_eq!(volumes(&stage), [1.0]);
}

#[test]
fn follows_the_listeners_volume_within_bounds() {
    // Given a song playing
    let mut stage = Stage::playing(&["a"], "a");

    // When the volume is set to half, to half again, and too high
    stage.player.set_volume(0.5);
    stage.player.set_volume(0.5);
    stage.player.set_volume(7.0);

    // Then the engine hears each change once
    assert_eq!(volumes(&stage), [0.5, 1.0]);
    assert!((stage.player.volume() - 1.0).abs() < f32::EPSILON);
}

#[test]
fn fades_out_and_pauses_when_a_timed_sleep_ends() {
    // Given a song playing with a 15-minute sleep timer
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage
        .player
        .start_sleep_timer(SleepChoice::Minutes(15), stage.now);

    // When five seconds are left, and then none
    stage.wait(895.0);
    stage.player.tick(stage.now);
    let faded = stage.engine.take_calls();
    stage.wait(5.0);
    stage.player.tick(stage.now);

    // Then the volume is halfway down, and playback pauses ready for the next play
    assert_eq!(faded, [EngineCall::SetVolume(0.5)]);
    assert_eq!(
        stage.engine.take_calls(),
        [EngineCall::Pause, EngineCall::SetVolume(1.0)]
    );
    assert_eq!(stage.player.sleep_timer(), SleepTimer::Off);
}

#[test]
fn turns_off_a_timed_sleep_that_ends_while_paused() {
    // Given paused playback with a 15-minute sleep timer
    let mut stage = Stage::playing(&["a"], "a");
    stage.player.pause(stage.now);
    stage
        .player
        .start_sleep_timer(SleepChoice::Minutes(15), stage.now);
    stage.engine.take_calls();

    // When the time is over
    stage.wait(900.0);
    stage.player.tick(stage.now);

    // Then the timer is off and there was nothing to pause
    assert_eq!(stage.player.sleep_timer(), SleepTimer::Off);
    assert_eq!(stage.engine.take_calls(), []);
}

#[test]
fn pauses_in_the_last_second_of_the_song() {
    // Given an end-of-track timer during playback
    let mut stage = Stage::playing(&["a", "b"], "a");
    stage
        .player
        .start_sleep_timer(SleepChoice::EndOfTrack, stage.now);

    // When the song reaches its last second
    stage.reach(199.5);

    // Then playback pauses and the timer is off
    assert_eq!(stage.engine.take_calls(), [EngineCall::Pause]);
    assert_eq!(stage.player.sleep_timer(), SleepTimer::Off);
}

#[test]
fn sleeps_when_a_song_is_shorter_than_it_said() {
    // Given an end-of-track timer, and an engine that moves on a minute early
    let mut stage = Stage::playing(&["a", "b", "c"], "a");
    stage
        .player
        .start_sleep_timer(SleepChoice::EndOfTrack, stage.now);
    stage.reach(140.0);

    // When it does
    stage.advanced("b");

    // Then the next song waits at its start
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(stage.player.status(), Some(PlaybackStatus::Paused));
    assert_eq!(stage.player.sleep_timer(), SleepTimer::Off);
}

#[test]
fn restores_a_session_once_its_page_lists_the_song() {
    // Given a saved session
    let mut stage = Stage::new();
    stage.player.restore_session(session("b", 42.0), stage.now);
    let before = stage.current().map(str::to_owned);

    // When its page registers its songs
    stage.register(&["a", "b", "c"], PlaybackMode::Normal);

    // Then the song waits where it was, and nothing needs saving
    let calls = stage.engine.take_calls();
    assert_eq!(before, None);
    assert!(calls.contains(&load("b", 42.0, PlaybackStart::Paused)));
    assert!(!calls.contains(&EngineCall::Play));
    assert_eq!(stage.next_uri(), stream("c"));
    assert_eq!(stage.player.take_session_to_save(), None);
}

#[test]
fn drops_a_session_once_something_else_played() {
    // Given a saved session, and another song that is already playing
    let mut stage = Stage::new();
    stage.player.restore_session(session("b", 42.0), stage.now);
    stage.click("c");

    // When the session's page registers
    stage.register(&["a", "b", "c"], PlaybackMode::Normal);

    // Then the listener's song plays on
    assert_eq!(stage.current(), Some("c"));
}

#[test]
fn saves_a_new_song_its_progress_and_a_pause() {
    // Given a song that was just started
    let mut stage = Stage::playing(&["a"], "a");
    let started = stage.player.take_session_to_save();

    // When it plays on and is paused
    stage.reach(4.0);
    let early = stage.player.take_session_to_save();
    stage.reach(12.0);
    let later = stage.player.take_session_to_save();
    stage.reach(15.0);
    stage.player.pause(stage.now);

    // Then the start, ten seconds of progress and the pause are saved
    assert_eq!(started, Some(session("a", 0.0)));
    assert_eq!(early, None);
    assert_eq!(later, Some(session("a", 12.0)));
    assert_eq!(
        stage.player.take_session_to_save(),
        Some(session("a", 15.0))
    );
    assert_eq!(stage.player.session(stage.now), Some(session("a", 15.0)));
}

#[test]
fn hands_out_a_song_once_half_of_it_was_heard() {
    // Given a 200-second song that plays from its start
    let mut stage = Stage::playing(&["a"], "a");
    for step in 0..25 {
        stage.reach(f64::from(step) * 4.0);
    }
    let before = stage.player.take_heard_tracks();

    // When it passes the middle
    stage.reach(100.0);
    stage.reach(104.0);

    // Then it counts as a play, once
    assert_eq!(before.len(), 0);
    assert_eq!(test_support::ids(&stage.player.take_heard_tracks()), ["a"]);
    assert_eq!(stage.player.take_heard_tracks().len(), 0);
}
