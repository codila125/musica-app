use rune::{Cx, Env, Key, KeyEvent, Mods, Runtime};

use super::*;
use crate::intro::Intro;
use crate::music::SourceKind;
use crate::settings::dialogs::Dialog;
use crate::state::testing::{Bench, jellyfin};

const WINDOW: (f32, f32) = (1280.0, 1400.0);

fn view(state: &State, cx: &mut Cx<State>) -> El {
    let theme = state.appearance.theme(cx);
    let layout = Layout {
        width: WINDOW.0,
        bottom: 0.0,
        has_two_columns: true,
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
    let mut window = Runtime::new(bench.state, view, WINDOW, Env::new(false, 1.0));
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
