//! What the listener sees and presses, over the whole app without a window.

use std::time::Instant;

use rune::{Env, Key, KeyEvent, Mods, Runtime};

use super::layout::FullLayout;
use super::seek_curve::RIM_LIFT;
use super::*;
use crate::music::SourceKind;
use crate::platform::audio::{AudioEvent, PlaybackFailure};
use crate::player::Player;
use crate::player::QueueOrigin;
use crate::player::test_support::{ids, track, tracks};
use crate::state::testing::{Bench, FakeSource};

/// An app that plays the first of these songs from its library.
pub fn playing(ids: &[&str]) -> Bench {
    playing_tracks(tracks(ids))
}

pub fn playing_track(track: Track) -> Bench {
    playing_tracks(vec![track])
}

fn playing_tracks(songs: Vec<Track>) -> Bench {
    let mut bench = Bench::with_source(FakeSource::with_songs(songs.clone()));
    let origin = QueueOrigin::Songs(SourceKind::Jellyfin);
    let first = songs[0].clone();
    bench.state.register_queue(origin.clone(), songs);
    bench
        .state
        .play(|player, now| player.toggle_track(&first, &origin, now));
    bench
}

const WIDE: (f32, f32) = (1280.0, 820.0);
const NARROW: (f32, f32) = (800.0, 700.0);

/// The app's own window over `bench`, once everything has come to rest.
fn window_of(bench: Bench, size: (f32, f32)) -> Runtime<State> {
    let mut window = Runtime::new(bench.state, crate::view, size, Env::new(false, 1.0));
    window.poll = Some(crate::poll);
    window.on_key = Some(crate::handle_key);
    window.check_live_only(false);
    run(&mut window, 2.0);
    window
}

fn run(window: &mut Runtime<State>, seconds: f64) {
    let mut left = seconds;
    while left > 0.0 {
        window.frame(1.0 / 60.0);
        left -= 1.0 / 60.0;
    }
}

fn paused(ids: &[&str]) -> Bench {
    let mut bench = playing(ids);
    bench.state.play(Player::pause);
    bench
}

fn press(window: &mut Runtime<State>, key: Key, cmd: bool) {
    let mods = Mods { cmd, ..Mods::NONE };
    window.key(KeyEvent { key, mods });
    window.frame(1.0 / 60.0);
}

fn space() -> Key {
    Key::Text(" ".to_owned())
}

fn drag(window: &mut Runtime<State>, from: (f32, f32), to: (f32, f32)) {
    window.pointer_down(from.0, from.1);
    window.frame(1.0 / 60.0);
    window.pointer_move(to.0, to.1);
    window.frame(1.0 / 60.0);
    window.pointer_up(to.0, to.1);
    window.frame(1.0 / 60.0);
}

fn shows(window: &Runtime<State>, role: &str, name: &str) -> bool {
    window.find_by_role(role, name).is_ok()
}

fn middle_of(window: &Runtime<State>, role: &str, name: &str) -> (f32, f32) {
    let [left, top, width, height] = window.find_by_role(role, name).unwrap().rect;
    (left + width / 2.0, top + height / 2.0)
}

#[test]
fn draws_nothing_while_the_song_is_paused() {
    // Given a paused song in the panel, and one in the full player
    let docked = Box::new(window_of(paused(&["a", "b"]), WIDE));
    let mut full = Box::new(window_of(paused(&["a", "b"]), WIDE));
    full.click("Open player");
    run(&mut full, 3.0);

    // When both have come to rest
    let mut windows = [docked, full];
    // The system's fonts for other scripts load on a thread and wake the window once.
    std::thread::sleep(Duration::from_millis(300));
    for window in &mut windows {
        run(window, 0.1);
    }

    // Then neither moves, nor wants to be woken
    for window in &windows {
        assert!(!window.animating());
        assert!(!window.live_pending());
        assert_eq!(window.next_wake(), None);
    }
}

#[test]
fn turns_the_record_in_few_steps_without_building_the_window() {
    // Given a song that plays in the full player
    let mut window = window_of(playing(&["a", "b"]), WIDE);
    window.click("Open player");
    run(&mut window, 3.0);
    let built_before = window.present_view_commits();

    // When a second goes by at sixty frames a second
    let mut steps = 0;
    for _ in 0..60 {
        let before = window.state.now_playing.dial.record_angle.get();
        window.frame(1.0 / 60.0);
        steps += u32::from(window.state.now_playing.dial.record_angle.get() > before);
    }

    // Then the record moved in about twenty steps, and the view was not asked again
    assert!((15..=20).contains(&steps), "{steps} steps");
    assert_eq!(window.present_view_commits(), built_before);
}

#[test]
fn rests_while_the_window_is_hidden() {
    // Given a song that plays
    let mut window = window_of(playing(&["a"]), WIDE);

    // When nobody can see the window any more
    window.set_live_visible(false);
    run(&mut window, 0.5);
    let before = window.state.now_playing.dial.record_angle.get();
    run(&mut window, 1.0);

    // Then the record rests, and nothing wants to wake the app
    let after = window.state.now_playing.dial.record_angle.get();
    assert_eq!(before.to_bits(), after.to_bits());
    assert_eq!(window.next_wake(), None);
}

#[test]
fn keeps_the_record_still_when_movement_is_unwanted() {
    // Given a computer that asks for less movement
    let mut window = window_of(playing(&["a"]), WIDE);
    window.set_system_reduced_motion(true);
    run(&mut window, 1.0);
    let before = window.state.now_playing.dial.record_angle.get();

    // When a song plays on
    run(&mut window, 1.0);

    // Then the record does not turn
    let after = window.state.now_playing.dial.record_angle.get();
    assert_eq!(before.to_bits(), after.to_bits());
}

#[test]
fn opens_from_the_bar_and_closes_with_escape() {
    // Given the small player at the bottom of a narrow window
    let mut window = window_of(paused(&["a"]), NARROW);

    // When it is pressed, and then Escape
    window.click("Open player");
    run(&mut window, 1.5);
    let is_open = shows(&window, "dialog", "Player");
    press(&mut window, Key::Escape, false);
    run(&mut window, 1.5);

    // Then the large player came and went
    assert!(is_open);
    assert!(!shows(&window, "dialog", "Player"));
    assert!(shows(&window, "button", "Open player"));
}

#[test]
fn closes_with_its_button() {
    // Given the large player
    let mut window = window_of(paused(&["a"]), WIDE);
    window.click("Open player");
    run(&mut window, 1.5);

    // When its button is pressed
    window.click("Close player");
    run(&mut window, 1.5);

    // Then the panel is back
    assert!(shows(&window, "region", "Now playing"));
}

#[test]
fn plays_and_pauses_with_space_even_after_a_click() {
    // Given a paused song whose next button was just clicked
    let mut window = window_of(paused(&["a", "b", "c"]), WIDE);
    window.click("Next track");
    run(&mut window, 0.2);

    // When Space is pressed
    let before = window.state.playback.player().is_playing();
    press(&mut window, space(), false);

    // Then it toggles the music instead of skipping again
    let player = window.state.playback.player();
    assert_ne!(player.is_playing(), before);
    assert_eq!(player.current_track().unwrap().id, "b");
}

#[test]
fn skips_changes_the_volume_and_opens_panels_from_the_keyboard() {
    // Given two songs, the first one paused
    let mut window = window_of(paused(&["a", "b"]), WIDE);

    // When the command key is pressed with an arrow to the side, one down, and U
    press(&mut window, Key::Right, true);
    run(&mut window, 0.2);
    press(&mut window, Key::Down, true);
    press(&mut window, Key::Command('u'), true);

    // Then the next song is there, a little quieter, with the queue open
    let player = window.state.playback.player();
    assert_eq!(player.current_track().unwrap().id, "b");
    assert!((player.volume() - 0.95).abs() < 0.001);
    let stage = window.state.now_playing.stage();
    assert_eq!(stage, Stage::Full(Some(Panel::Queue)));
}

#[test]
fn seeks_by_dragging_the_sun_along_the_rim() {
    // Given a song at its start in the large player
    let mut window = window_of(paused(&["a"]), WIDE);
    window.click("Open player");
    run(&mut window, 1.5);

    // When the sun is dragged from the start of the rim to its top
    let layout = FullLayout::of(WIDE, SidePanel::Closed);
    let line = layout.horizon_top - RIM_LIFT;
    let end = layout.curve.end();
    drag(
        &mut window,
        (640.0 - end.offset, line + end.drop),
        (640.0, line),
    );

    // Then the song is at its middle
    let progress = window.state.playback.player().progress(Instant::now());
    assert!(
        (progress.position_seconds - 100.0).abs() < 0.5,
        "{progress:?}"
    );
}

#[test]
fn seeks_with_the_arrow_keys() {
    // Given the line of the song with the keyboard on it
    let mut window = window_of(paused(&["a"]), WIDE);
    window.focus_by_role("slider", "Playback position");

    // When the right arrow is pressed twice
    press(&mut window, Key::Right, false);
    press(&mut window, Key::Right, false);

    // Then the song is twenty seconds in
    let progress = window.state.playback.player().progress(Instant::now());
    assert!((progress.position_seconds - 20.0).abs() < 0.001);
}

fn singing() -> Runtime<State> {
    let lines: Vec<String> = (0..40)
        .map(|line| format!("[{:02}:{:02}.00]Line {line}", line * 5 / 60, line * 5 % 60))
        .collect();
    let mut bench = playing_track(Track {
        lyrics: Some(lines.join("\n")),
        ..track("a")
    });
    bench.state.play(Player::pause);
    bench.state.play(|player, now| player.seek(100.0, now));
    bench
        .state
        .open_player(Some(Panel::Lyrics), &mut Tx::default());
    bench.settle();
    window_of(bench, WIDE)
}

fn line_top(window: &Runtime<State>, line: &str) -> f32 {
    window.find_by_role("button", line).unwrap().rect[1]
}

#[test]
fn keeps_the_sung_line_in_its_place() {
    // Given lyrics opened in the middle of a song
    let mut window = singing();
    let place = line_top(&window, "Line 20");

    // When the song moves to a later line
    window.update(|state, _| state.seek_to(150.0));
    run(&mut window, 2.0);

    // Then that line rests where the one before did
    let layout = FullLayout::of(WIDE, SidePanel::Open).panel.unwrap().frame;
    assert!(place > layout.top && place < layout.top + layout.height / 2.0);
    assert!((line_top(&window, "Line 30") - place).abs() < 2.0);
}

#[test]
fn lets_the_listener_read_elsewhere_and_then_comes_back() {
    // Given lyrics that follow the song
    let mut window = singing();
    let place = line_top(&window, "Line 20");
    let (x, y) = middle_of(&window, "button", "Line 20");

    // When the listener scrolls away and leaves them alone
    window.pointer_move(x, y);
    window.wheel_xy(x, y, 0.0, 400.0);
    run(&mut window, 1.5);
    let while_reading = line_top(&window, "Line 20");
    run(&mut window, 5.0);

    // Then they stay there for a while, and find their way back
    assert!((while_reading - place).abs() > 100.0);
    assert!((line_top(&window, "Line 20") - place).abs() < 2.0);
}

#[test]
fn plays_from_the_line_that_is_pressed() {
    // Given lyrics around the middle of a song
    let mut window = singing();

    // When a line a little further down is pressed
    window.click_by_role("button", "Line 22");
    window.frame(1.0 / 60.0);

    // Then the song goes on from there
    let progress = window.state.playback.player().progress(Instant::now());
    assert!((progress.position_seconds - 110.0).abs() < 0.001);
}

fn queue_open(ids: &[&str]) -> Runtime<State> {
    let mut bench = paused(ids);
    let mut tx = Tx::default();
    bench.state.open_player(Some(Panel::Queue), &mut tx);
    bench.state.now_playing.pulse = Pulse::default();
    window_of(bench, WIDE)
}

#[test]
fn reorders_the_queue_by_its_handle() {
    // Given three songs in the queue
    let mut window = queue_open(&["now", "a", "b", "c"]);
    let from = middle_of(&window, "button", "Reorder a");

    // When the first is dragged two rows down
    drag(&mut window, from, (from.0, from.1 + 124.0));
    run(&mut window, 0.5);

    // Then it plays last, and is drawn there
    assert_eq!(
        ids(window.state.playback.player().upcoming()),
        ["b", "c", "a"]
    );
    let now = middle_of(&window, "button", "Reorder a");
    assert!((now.1 - from.1 - 124.0).abs() < 1.0);
}

#[test]
fn scrolls_a_long_queue_under_a_song_held_at_its_edge() {
    // Given a queue longer than the window
    let names: Vec<String> = (0..60).map(|index| format!("song {index}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    let mut window = queue_open(&names);
    let from = middle_of(&window, "button", "Reorder song 1");
    let layout = FullLayout::of(WIDE, SidePanel::Open).panel.unwrap().frame;

    // When a song is held at the lower edge for two seconds and let go
    window.pointer_down(from.0, from.1);
    window.frame(1.0 / 60.0);
    let edge = layout.top + layout.height - 6.0;
    window.pointer_move(from.0, edge);
    run(&mut window, 2.0);
    window.pointer_up(from.0, edge);
    run(&mut window, 0.5);

    // Then it lands further down than the window reaches
    let upcoming = ids(window.state.playback.player().upcoming());
    let place = upcoming.iter().position(|id| *id == "song 1").unwrap();
    assert!(place > 12, "landed at {place}");
}

#[test]
fn changes_the_queue_from_the_keyboard_and_removes_songs() {
    // Given three songs in the queue
    let mut window = queue_open(&["now", "a", "b", "c"]);

    // When the first is moved down with an arrow key, and another is removed
    window.focus_by_role("button", "Reorder a");
    press(&mut window, Key::Down, false);
    window.click("Remove c from Up Next");
    run(&mut window, 0.5);

    // Then the queue shows both changes
    assert_eq!(ids(window.state.playback.player().upcoming()), ["b", "a"]);
}

#[test]
fn starts_a_sleep_timer_from_beside_its_button() {
    // Given a song in the panel
    let mut window = window_of(paused(&["a"]), WIDE);

    // When the moon is pressed and half an hour is chosen
    window.click("sleep timer");
    run(&mut window, 1.0);
    window.click("30 minutes");
    run(&mut window, 1.0);

    // Then the choice is gone, and the button counts down
    assert!(!window.state.now_playing.is_sleep_menu_open());
    let label = "Sleep timer, 30 minutes left";
    assert!(shows(&window, "button", label));
}

#[test]
fn says_why_a_song_does_not_play() {
    // Given a song that could not be fetched
    let mut bench = playing(&["a"]);
    bench.state.hear(AudioEvent::Failed {
        track_id: "a".to_owned(),
        failure: PlaybackFailure::Unreachable,
    });
    let mut window = window_of(bench, WIDE);

    // When the listener tries again
    let was_told = shows(&window, "button", "Try again");
    window.click("Try again");
    run(&mut window, 0.5);

    // Then the message is gone and the song plays
    assert!(was_told);
    assert!(!shows(&window, "button", "Try again"));
    assert!(window.state.playback.player().is_playing());
}

#[test]
fn likes_the_song_that_plays() {
    // Given a song nobody has liked yet
    let mut window = window_of(paused(&["a"]), WIDE);

    // When the heart is pressed
    window.click("like");
    run(&mut window, 1.0);

    // Then the song is liked
    assert!(shows(&window, "button", "Unlike track"));
}
