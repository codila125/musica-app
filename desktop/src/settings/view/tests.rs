use rune::{CopyError, Cx, Env, Key, KeyEvent, Mods, Runtime};

use super::*;
use crate::intro::Intro;
use crate::music::SourceKind;
use crate::platform::fetch::testing::Answer;
use crate::settings::dialogs::Dialog;
use crate::state::testing::{Bench, jellyfin};
use crate::updates::UpdateStatus;
use crate::updates::release::Install;

const WINDOW: (f32, f32) = (1280.0, 1400.0);
/// What the smallest window with the player at its right leaves for the page.
const BESIDE_PLAYER: (f32, f32) = (534.0, 2400.0);

fn view(state: &State, cx: &mut Cx<State>) -> El {
    let theme = state.appearance.theme(cx);
    let layout = Layout {
        width: cx.window_size().0,
        bottom: 0.0,
    };
    el().w_full()
        .h_full()
        .child(state.settings_page(&theme, layout))
        .children(state.settings_overlay(&theme))
        .children(state.sign_in_overlay(&theme))
        .children(state.crash_overlay(&theme))
        .children(state.intro_overlay(&theme, WINDOW))
}

fn shown(bench: Bench) -> Runtime<State> {
    shown_in(bench, WINDOW)
}

fn shown_in(bench: Bench, size: (f32, f32)) -> Runtime<State> {
    let mut window = Runtime::new(bench.state, view, size, Env::new(false, 1.0));
    wait(&mut window);
    window
}

fn wait(window: &mut Runtime<State>) {
    for _ in 0..60 {
        window.frame(1.0 / 60.0);
    }
}

fn press(window: &mut Runtime<State>, role: &str, label: &str) {
    window.click_by_role(role, label);
    wait(window);
}

#[test]
fn opens_the_sign_in_dialog_from_a_server_row() {
    // Given no server
    let mut window = shown(Bench::new());

    // When Connect is pressed for Jellyfin
    press(&mut window, "button", "Connect Jellyfin");

    // Then its dialog is open
    window.find_by_role("dialog", "Jellyfin").expect("open");
}

#[test]
fn flips_a_switch_and_remembers_it() {
    // Given volume evening on
    let mut window = shown(Bench::new());

    // When its switch is pressed
    press(&mut window, "switch", "Even out volume");

    // Then it is off
    assert!(!window.state.preferences.is_normalization_enabled);
}

#[test]
fn asks_before_signing_out() {
    // Given a signed-in server with its details open
    let mut bench = Bench::new();
    bench.state.add_server(jellyfin());
    bench.state.settings.dialog = Some(Dialog::Server(SourceKind::Jellyfin));
    let mut window = shown(bench);

    // When Disconnect is pressed
    press(&mut window, "button", "Disconnect");

    // Then it asks first and nothing is gone yet
    let kind = SourceKind::Jellyfin;
    assert_eq!(window.state.settings.dialog, Some(Dialog::SignOut(kind)));
    assert!(window.state.sources.server(kind).is_some());
}

#[test]
fn closes_the_sign_in_dialog_on_escape() {
    // Given an open sign-in dialog
    let mut bench = Bench::new();
    bench.state.open_sign_in(SourceKind::Subsonic);
    let mut window = shown(bench);

    // When Escape is pressed
    window.key(KeyEvent {
        key: Key::Escape,
        mods: Mods::NONE,
    });
    wait(&mut window);

    // Then the dialog and what was typed are gone
    assert!(window.state.sign_in.form.is_none());
}

#[test]
fn throws_the_report_away_when_its_offer_is_closed() {
    // Given an offered crash report
    let mut bench = Bench::new();
    bench.state.crash_report.found = Some("it broke".to_owned());
    let mut window = shown(bench);

    // When Close is pressed
    press(&mut window, "button", "Close");

    // Then it is not offered any more
    assert_eq!(window.state.crash_report.found, None);
}

#[test]
fn skips_the_launch_animation_on_a_press() {
    // Given the animation over the page
    let mut bench = Bench::new();
    bench.state.intro = Intro::Entering {
        until: f64::INFINITY,
    };
    let mut window = shown(bench);

    // When the window is pressed
    window.pointer_down(10.0, 10.0);
    window.pointer_up(10.0, 10.0);
    wait(&mut window);

    // Then it is over
    assert_eq!(window.state.intro, Intro::Done);
}

fn left_of(window: &Runtime<State>, heading: &str) -> f32 {
    window.find_by_role("heading", heading).expect("shown").rect[0]
}

#[test]
fn stacks_its_cards_where_the_player_leaves_little_room() {
    // Given the room beside the player's panel, and a wide window
    let narrow = shown_in(Bench::new(), BESIDE_PLAYER);
    let wide = shown(Bench::new());

    // When the cards are laid out
    let place = |window| (left_of(window, "Appearance"), left_of(window, "Playback"));
    let (stacked, side_by_side) = (place(&narrow), place(&wide));

    // Then they share one column in the first and stand side by side in the second
    assert!((stacked.0 - stacked.1).abs() < 1.0);
    assert!(side_by_side.1 > side_by_side.0 + 300.0);
}

#[test]
fn keeps_a_long_folder_name_clear_of_its_button() {
    // Given a folder whose name has no place to break
    let folder = format!("/Volumes/{}", "LosslessCollection".repeat(8));
    let mut bench = Bench::new();
    bench.state.preferences.music_folders = vec![folder.clone().into()];

    // When it is shown beside the player's panel
    let window = shown_in(bench, BESIDE_PLAYER);

    // Then the name ends before the button that removes it
    let elements = window.elements();
    let name = elements
        .iter()
        .find(|element| element.text.as_deref() == Some(&*folder));
    let name = name.expect("shown");
    let [width, _] = name.text_size.expect("measured");
    let remove = window.find_by_role("button", &format!("Remove {folder}"));
    assert!(name.rect[0] + width <= remove.expect("shown").rect[0]);
}

/// The page after a check that was answered with `answer`.
fn checked(answer: Answer) -> Runtime<State> {
    let mut bench = Bench::new();
    bench.serve(answer);
    bench.state.check_for_updates();
    bench.settle();
    shown(bench)
}

fn says(window: &Runtime<State>, words: &str) -> bool {
    let elements = window.elements();
    let mut texts = elements
        .iter()
        .filter_map(|element| element.text.as_deref());
    texts.any(|text| text.contains(words))
}

#[test]
fn starts_a_check_from_the_version_row() {
    // Given the settings page before any check
    let mut window = shown(Bench::new());

    // When "Check for updates" is pressed
    press(&mut window, "button", "Check for updates");

    // Then the newest version is being asked for, and the button waits
    assert_eq!(window.state.update, UpdateStatus::Checking);
    assert!(says(&window, "Checking…"));
    let button = window.find_by_role("button", "Check for updates");
    assert!(button.expect("shown").disabled);
}

#[test]
fn says_when_this_is_the_newest_version() {
    // Given a tap that has nothing newer
    let answer = Answer::text("  version \"0.0.1\"\n");

    // When a check has finished
    let window = checked(answer);

    // Then the row says so and can ask again
    assert!(says(&window, "Up to date"));
    window
        .find_by_role("button", "Check for updates")
        .expect("shown");
}

#[test]
fn says_when_the_check_failed_and_lets_it_be_tried_again() {
    // Given a tap that does not have the file
    let mut window = checked(Answer::status(404));

    // When the button is pressed again
    assert!(says(&window, "Couldn’t check for updates"));
    press(&mut window, "button", "Check for updates");

    // Then a new check is on its way
    assert_eq!(window.state.update, UpdateStatus::Checking);
}

#[test]
fn copies_the_upgrade_command_and_says_where_to_paste_it() {
    // Given a newer version in the tap
    let mut window = checked(Answer::text("  version \"999.0.0\"\n"));
    assert!(says(&window, "Version 999.0.0 is available"));

    // When "Copy command" is pressed and the clipboard takes it
    press(&mut window, "button", "Copy command");
    let write = window.take_copy_request().expect("something to copy");
    assert_eq!(&*write, Install::running().command());
    window.complete_copy(write.id().expect("answered"), Ok(()));
    wait(&mut window);

    // Then a notice tells the listener to paste it in the terminal
    let notice = window.state.notices.current().expect("a notice");
    assert_eq!(notice.title, "Command copied");
    assert_eq!(
        notice.message.as_deref(),
        Some("Paste it in the terminal, then restart Musica.")
    );
}

#[test]
fn says_when_the_command_could_not_be_copied() {
    // Given a newer version in the tap
    let mut window = checked(Answer::text("  version \"999.0.0\"\n"));

    // When the clipboard refuses the command
    press(&mut window, "button", "Copy command");
    let write = window.take_copy_request().expect("something to copy");
    let refusal = Err(CopyError::Failed("no clipboard".to_owned()));
    window.complete_copy(write.id().expect("answered"), refusal);
    wait(&mut window);

    // Then the notice says so
    let notice = window.state.notices.current().expect("a notice");
    assert_eq!(notice.title, "Couldn’t copy the command");
}
