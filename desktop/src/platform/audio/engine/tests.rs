mod stage;

use self::stage::{Stage, file, server_item};
use super::super::test_server::{Behavior, TestServer};
use super::super::test_support::{asset, shift, tone_error, wav};
use super::super::{AudioItem, PlaybackFailure, PlaybackStart};
use super::*;
use crate::platform::paths::TestFolder;

/// Long enough for the sound to have faded in.
const START: usize = 480;

fn advanced(track_id: &str) -> AudioEvent {
    AudioEvent::Advanced {
        track_id: track_id.to_owned(),
    }
}

fn finished(track_id: &str) -> AudioEvent {
    AudioEvent::Finished {
        track_id: track_id.to_owned(),
    }
}

fn failed(track_id: &str, failure: PlaybackFailure) -> AudioEvent {
    AudioEvent::Failed {
        track_id: track_id.to_owned(),
        failure,
    }
}

#[test]
fn joins_two_tracks_without_a_trace() {
    // Given one second of a tone, cut in two in the middle of a wave
    let mut stage = Stage::new(48_000);
    let first = file("a", &wav(48_000, 0..23_987));
    let second = file("b", &wav(48_000, 23_987..48_000));

    // When both are played after each other
    stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(second.item()));
    stage.play_until(&finished("b"));

    // Then every sample is that of the uncut tone
    let heard = stage.heard();
    assert_eq!(heard.len(), 48_000);
    assert!(tone_error(&heard[START..], 48_000, 480) < 0.0001);
    assert_eq!(stage.changes(), [advanced("b"), finished("b")]);
}

#[test]
fn joins_tracks_that_have_to_be_resampled() {
    // Given two CD tracks, and a CD track before a 96 kHz one, for a 48 kHz sound card
    let pairs = [
        (wav(44_100, 0..22_050), wav(44_100, 22_050..44_100)),
        (wav(44_100, 0..22_050), wav(96_000, 48_000..96_000)),
    ];

    // When each pair is played
    let results = pairs.map(|(first, second)| {
        let mut stage = Stage::new(48_000);
        let (first, second) = (file("a", &first), file("b", &second));
        stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
        stage.engine.set_next(Some(second.item()));
        stage.play_until(&finished("b"));
        stage.heard()
    });

    // Then the tone goes on across the join
    for heard in results {
        assert_eq!(heard.len(), 48_000);
        let error = tone_error(&heard[START..], 48_000, 480);
        assert!(error < 0.001, "off by {error}");
    }
}

#[test]
fn joins_compressed_tracks_on_the_right_frame() {
    // Given both halves of a tone, in formats that add silence around a track
    let formats = [
        ("mp3", 44_100),
        ("m4a", 44_100),
        ("ogg", 44_100),
        ("opus", 48_000),
    ];

    // When they are played after each other
    let results = formats.map(|(format, rate)| {
        let mut stage = Stage::new(rate);
        let first = file("a", &asset(&format!("half-a.{format}")));
        let second = file("b", &asset(&format!("half-b.{format}")));
        stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
        stage.engine.set_next(Some(second.item()));
        stage.play_until(&finished("b"));
        (format, rate, stage.heard())
    });

    // Then the second half starts exactly where the first ends
    for (format, rate, heard) in results {
        let cut = if rate == 48_000 { 24_010 } else { 22_000 };
        assert_eq!(heard.len(), usize::try_from(rate).unwrap(), "{format}");
        let around = 1_000;
        let start = usize::try_from(cut - around).unwrap();
        assert_eq!(
            shift(&heard[start..start + 2_000], rate, cut - around),
            0,
            "{format}"
        );
    }
}

#[test]
fn changes_its_mind_about_what_comes_next_at_the_last_moment() {
    // Given a track whose successor is already on its way to the sound card
    let mut stage = Stage::new(48_000);
    let first = file("a", &wav(48_000, 0..9_600));
    let wrong = file("wrong", &wav(48_000, 100..9_700));
    let right = file("right", &wav(48_000, 9_600..48_000));
    stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(wrong.item()));
    while stage
        .engine
        .next
        .as_ref()
        .is_some_and(|next| next.start.is_none())
    {
        stage.step();
    }

    // When another one takes its place
    stage.engine.set_next(Some(right.item()));
    stage.play_until(&finished("right"));

    // Then only that one is heard
    assert_eq!(stage.changes(), [advanced("right"), finished("right")]);
    let heard = stage.heard();
    let end = &heard[heard.len() - 38_400..];
    assert!(tone_error(end, 48_000, 9_600) < 0.0001);
}

#[test]
fn ends_after_the_current_track_when_nothing_is_next() {
    // Given a track with a successor
    let mut stage = Stage::new(44_100);
    let (first, second) = (
        file("a", &wav(48_000, 0..9_600)),
        file("b", &wav(48_000, 0..9_600)),
    );
    stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(second.item()));

    // When the successor is taken back
    stage.engine.set_next(None);
    stage.play_until(&finished("a"));

    // Then the first is heard to its end and nothing else is
    assert_eq!(stage.changes(), [finished("a")]);
    assert_eq!(stage.heard().len(), 8_820);
}

#[test]
fn jumps_and_reports_it_at_once() {
    // Given a playing track that has a successor
    let mut stage = Stage::new(48_000);
    let first = file("a", &wav(48_000, 0..96_000));
    let second = file("b", &wav(48_000, 96_000..97_000));
    stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(second.item()));
    stage.play_seconds(0.3);

    // When it jumps to 1.5 seconds
    stage.engine.seek(1.5);
    let reported = stage.last_position();
    stage.play_until(&finished("b"));

    // Then the new position was reported before anything else, and the sound goes on from there
    assert_eq!(reported, Some((1.5, Some(2.0))));
    let heard = stage.heard();
    let rest = &heard[heard.len() - 25_000 + START..];
    assert!(tone_error(rest, 48_000, 72_480) < 0.0001);
}

#[test]
fn starts_in_the_middle_and_paused() {
    // Given a track loaded halfway in, paused
    let mut stage = Stage::new(48_000);
    let track = file("a", &wav(44_100, 0..44_100));
    stage.engine.load(track.item(), 0.5, PlaybackStart::Paused);
    stage.play_seconds(0.1);
    let before = stage.heard().len();

    // When it is played
    stage.engine.set_playing(true);
    stage.play_until(&finished("a"));

    // Then nothing was heard before, and the second half after
    assert_eq!(before, 0);
    assert_eq!(stage.heard().len(), 24_000);
}

#[test]
fn moves_to_the_new_sound_card_when_the_old_one_goes() {
    // Given a track playing through headphones
    let mut stage = Stage::new(48_000);
    let track = file("a", &wav(48_000, 0..48_000));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    stage.play_seconds(0.4);
    let before = stage.heard().len();

    // When they are unplugged, and the loudspeakers run at another rate
    stage.unplug(44_100);
    stage.play_until(&finished("a"));

    // Then the rest is heard from where it stopped
    let rest = &stage.heard()[before..];
    assert_eq!(rest.len(), (48_000 - before) * 441 / 480);
    assert_eq!(stage.changes(), [finished("a")]);
}

#[test]
fn waits_for_a_sound_card() {
    // Given a computer without a sound card
    let mut stage = Stage::new(48_000);
    stage.set_plugged(false);
    let track = file("a", &wav(48_000, 0..4_800));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    stage.play_until(&AudioEvent::Buffering(true));

    // When one is plugged in
    stage.set_plugged(true);
    stage.play_until(&finished("a"));

    // Then the whole track is heard
    assert_eq!(stage.heard().len(), 4_800);
}

#[test]
fn lets_the_sound_card_sleep_during_a_pause() {
    // Given a track that is paused
    let mut stage = Stage::new(48_000);
    let track = file("a", &wav(48_000, 0..48_000));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    stage.play_seconds(0.1);
    stage.engine.set_playing(false);

    // When some seconds pass, and it plays again
    while stage.engine.next_look() != Some(PAUSED_INTERVAL) {
        stage.step();
    }
    let was_awake = stage.is_awake();
    stage.engine.set_playing(true);
    stage.play_until(&finished("a"));

    // Then the sound card slept, and nothing of the track is missing
    assert!(!was_awake);
    assert!(stage.is_awake());
    assert_eq!(stage.heard().len(), 48_000);
}

#[test]
fn looks_seldom_while_enough_sound_is_on_its_way() {
    // Given a long track that has just begun
    let mut stage = Stage::new(8_000);
    let track = file("a", &wav(8_000, 0..80_000));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    let at_first = stage.engine.next_look();

    // When some of it was heard
    stage.play_seconds(0.5);

    // Then the engine is in no hurry any more
    assert_eq!(at_first, Some(HURRIED_INTERVAL));
    assert_eq!(stage.engine.next_look(), Some(STEADY_INTERVAL));
}

#[test]
fn looks_in_time_for_the_next_track() {
    // Given a short track with another after it
    let mut stage = Stage::new(8_000);
    let (first, second) = (
        file("a", &wav(8_000, 0..4_000)),
        file("b", &wav(8_000, 0..80_000)),
    );
    stage.engine.load(first.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(second.item()));

    // When the first is about to end
    stage.play_seconds(0.4);

    // Then the engine wakes when the next one begins, not later
    let next_look = stage.engine.next_look().unwrap();
    assert!(next_look < Duration::from_millis(110), "{next_look:?}");
}

#[test]
fn reports_a_broken_track_when_its_turn_comes() {
    // Given a good track before a broken one
    let mut stage = Stage::new(48_000);
    let good = file("a", &wav(48_000, 0..9_600));
    let broken = file("b", b"this is not sound");
    stage.engine.load(good.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(broken.item()));

    // When the good one ends
    let failure = failed("b", PlaybackFailure::Unplayable);
    stage.play_until(&failure);

    // Then all of it was heard, and only then the other fails
    assert_eq!(stage.heard().len(), 9_600);
    assert_eq!(stage.changes(), [advanced("b"), failure]);
}

#[test]
fn reports_a_missing_server_even_while_paused() {
    // Given an address where nobody listens
    let closed = std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();
    let mut stage = Stage::new(48_000);

    // When a track there is loaded without playing it
    let item = AudioItem {
        track_id: "a".to_owned(),
        uri: format!("http://{closed}/"),
    };
    stage.engine.load(item, 0.0, PlaybackStart::Paused);
    let failure = failed("a", PlaybackFailure::Unreachable);
    stage.play_until(&failure);

    // Then that is the only thing reported
    assert_eq!(stage.changes(), [failure]);
}

#[test]
fn says_when_the_network_is_too_slow() {
    // Given a server that stops halfway through one second of sound
    let server = TestServer::start(wav(8_000, 0..8_000), Behavior::Stalls);
    let mut stage = Stage::new(8_000);

    // When its track is played
    stage
        .engine
        .load(server_item(&server), 0.0, PlaybackStart::Playing);
    stage.play_until(&AudioEvent::Buffering(true));

    // Then what had arrived was heard, and stopping takes the spinner away
    assert!(stage.heard().len() > 1_000);
    stage.engine.stop();
    stage.play_until(&AudioEvent::Buffering(false));
    assert_eq!(stage.changes(), []);
}

#[test]
fn stops_at_a_track_that_fails_although_the_next_one_is_ready() {
    // Given a broken track with a good one after it
    let mut stage = Stage::new(48_000);
    let broken = file("a", b"this is not sound");
    let good = file("b", &wav(48_000, 0..9_600));

    // When it is played
    stage
        .engine
        .load(broken.item(), 0.0, PlaybackStart::Playing);
    stage.engine.set_next(Some(good.item()));
    let failure = failed("a", PlaybackFailure::Unplayable);
    stage.play_until(&failure);

    // Then the listener is told, and the next one does not start by itself
    assert_eq!(stage.changes(), [failure]);
    assert_eq!(stage.heard().len(), 0);
}

#[test]
fn tries_a_next_track_again_that_could_not_be_reached_early() {
    // Given a next track whose folder is not there yet
    let mut stage = Stage::new(48_000);
    let first = file("a", &wav(48_000, 0..9_600));
    let folder = TestFolder::new();
    let place = folder.path().join("disk");
    std::fs::write(&place, b"not a folder").unwrap();
    let second = AudioItem {
        track_id: "b".to_owned(),
        uri: format!("file://{}/song.wav", place.display()),
    };
    stage.engine.load(first.item(), 0.0, PlaybackStart::Paused);
    stage.engine.set_next(Some(second));
    let has_failed = |stage: &Stage| {
        let next = stage.engine.next.as_ref();
        next.is_some_and(|next| next.feed.has_ready(f64::MAX))
    };
    while !has_failed(&stage) {
        stage.step();
    }

    // When it is there by the time its turn comes
    std::fs::remove_file(&place).unwrap();
    std::fs::create_dir(&place).unwrap();
    std::fs::write(place.join("song.wav"), wav(48_000, 9_600..19_200)).unwrap();
    stage.engine.set_playing(true);
    stage.play_until(&finished("b"));

    // Then it plays
    assert_eq!(stage.changes(), [advanced("b"), finished("b")]);
    assert_eq!(stage.heard().len(), 19_200);
}

#[test]
fn keeps_a_sound_card_open_that_cannot_rest() {
    // Given a paused track on a sound card that cannot be paused
    let mut stage = Stage::new(48_000);
    stage.make_restless();
    let track = file("a", &wav(48_000, 0..48_000));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    stage.play_seconds(0.1);
    stage.engine.set_playing(false);

    // When it has refused to rest, and more time passes
    while stage.refusals_and_openings().0 == 0 {
        stage.step();
    }
    for _ in 0..50 {
        stage.step();
    }

    // Then it is neither asked again nor opened anew
    assert_eq!(stage.refusals_and_openings(), (1, 1));
}

#[test]
fn says_again_that_the_network_is_slow_for_another_track() {
    // Given a track that ran dry
    let server = TestServer::start(wav(8_000, 0..8_000), Behavior::Stalls);
    let mut stage = Stage::new(8_000);
    let item = server_item(&server);
    stage.engine.load(item.clone(), 0.0, PlaybackStart::Playing);
    stage.play_until(&AudioEvent::Buffering(true));
    stage.forget_events();

    // When another is loaded that runs dry too
    stage.engine.load(item, 0.0, PlaybackStart::Playing);

    // Then the spinner is asked for again
    stage.play_until(&AudioEvent::Buffering(true));
}

#[test]
fn reports_the_position_at_once_when_it_goes_on() {
    // Given a track that was paused right after it reported its position
    let mut stage = Stage::new(8_000);
    let track = file("a", &wav(8_000, 0..80_000));
    stage.engine.load(track.item(), 0.0, PlaybackStart::Playing);
    stage.play_seconds(0.3);
    stage.engine.set_playing(false);
    stage.step();
    stage.forget_events();

    // When it goes on for a moment
    stage.engine.set_playing(true);
    stage.play_seconds(0.5);

    // Then the position was reported again
    assert!(stage.last_position().is_some());
}
