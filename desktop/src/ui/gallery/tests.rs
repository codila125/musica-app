use rune::{ElementInfo, Env, Key, KeyEvent, Mods, Runtime};

use super::{Gallery, Pane};
use crate::music::track::{SortDirection, SortSelection, TrackSort};
use crate::shell::navigation::SearchBar;
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::ui::choice::SwitchState;
use crate::ui::notice::Notice;
use crate::ui::picture_files::Glyph;
use crate::{SMALLEST_WINDOW, WINDOW_SIZE, handle_key, view};

type Window = Runtime<State>;

/// The smallest window, on one pane, once everything in it has arrived.
fn a_window_with(pane: Pane) -> Window {
    a_window_of(SMALLEST_WINDOW, a_gallery_at(pane))
}

/// A window high enough to show the whole pane without scrolling.
fn a_large_window_with(pane: Pane) -> Window {
    a_window_of(WINDOW_SIZE, a_gallery_at(pane))
}

fn a_gallery_at(pane: Pane) -> State {
    State {
        gallery: Some(Gallery::new(pane)),
        ..crate::launch::still()
    }
}

fn a_window_of(size: (f32, f32), state: State) -> Window {
    let mut window = Runtime::new(state, view, size, Env::new(true, 2.0));
    settle(&mut window);
    window
}

fn settle(window: &mut Window) {
    for _ in 0..180 {
        window.frame(1.0 / 60.0);
    }
}

fn press(window: &mut Window, role: &str, name: &str) {
    window.click_by_role(role, name);
    settle(window);
}

fn press_key(window: &mut Window, key: Key) {
    let event = KeyEvent {
        key,
        mods: Mods::NONE,
    };
    window.key(event);
    settle(window);
}

fn is_shown(window: &Window, role: &str, name: &str) -> bool {
    !window.find_all_by_role(role, name).is_empty()
}

fn gallery(window: &Window) -> &Gallery {
    window.state.gallery.as_ref().unwrap()
}

#[test]
fn opens_a_tab_that_is_pressed() {
    // Given the app on its first tab
    let mut window = a_window_of(SMALLEST_WINDOW, crate::launch::still());

    // When Playlists is pressed on the record
    press(&mut window, "tab", "Playlists");

    // Then its page is open, with its name at the top as well as on the record
    assert_eq!(window.state.navigation.tab(), Tab::Playlists);
    assert_eq!(window.find_all_by_role("text", "Playlists").len(), 2);
}

#[test]
fn turns_a_switch_off() {
    // Given a switch that is on
    let mut window = a_window_with(Pane::Settings);

    // When it is pressed
    press(&mut window, "switch", "Even out volume");

    // Then it is off
    assert_eq!(gallery(&window).switch, SwitchState::Off);
}

#[test]
fn leaves_a_disabled_switch_alone() {
    // Given a switch that cannot be used
    let mut window = a_window_with(Pane::Settings);

    // When it is pressed
    let [x, y, width, height] = window.find_by_role("switch", "Notifications").unwrap().rect;
    window.pointer_down(x + width / 2.0, y + height / 2.0);
    window.pointer_up(x + width / 2.0, y + height / 2.0);

    // Then nothing changes
    assert_eq!(gallery(&window).switch, SwitchState::On);
}

#[test]
fn chooses_another_order() {
    // Given the card with the ways to sort
    let mut window = a_window_with(Pane::SortCard);

    // When another order is pressed
    press(&mut window, "radio", "Shortest");

    // Then it is the chosen one
    let expected = SortSelection {
        sort: TrackSort::Length,
        direction: SortDirection::Ascending,
    };
    assert_eq!(gallery(&window).sort, expected);
}

#[test]
fn closes_a_card_with_escape() {
    // Given an open card
    let mut window = a_window_with(Pane::SortCard);

    // When Escape is pressed
    press_key(&mut window, Key::Escape);

    // Then it is gone
    assert!(!is_shown(&window, "dialog", "Sort songs"));
}

#[test]
fn closes_a_card_by_pressing_beside_it() {
    // Given an open card at the left
    let mut window = a_window_with(Pane::SortCard);
    let (width, height) = SMALLEST_WINDOW;

    // When the far corner of the window is pressed
    window.pointer_down(width - 8.0, height - 8.0);
    window.pointer_up(width - 8.0, height - 8.0);
    settle(&mut window);

    // Then it is gone
    assert!(!is_shown(&window, "dialog", "Sort songs"));
}

#[test]
fn shows_a_typed_password_only_when_asked() {
    // Given a filled password field, whose words assistive technology cannot read
    let mut window = a_window_with(Pane::Fields);
    let hidden = is_shown(&window, "button", "Hide password");

    // When the eye beside it is pressed
    press(&mut window, "button", "Show password");

    // Then the password is shown, and can be hidden again
    assert!(!hidden);
    assert!(is_shown(&window, "button", "Hide password"));
}

#[test]
fn clears_the_search() {
    // Given a search for something
    let mut window = a_window_with(Pane::Search);

    // When the cross is pressed
    press(&mut window, "button", "Clear search");

    // Then the field is empty, and there is nothing left to clear
    assert_eq!(gallery(&window).query.text, "");
    assert!(!is_shown(&window, "button", "Clear search"));
}

#[test]
fn moves_the_volume_to_the_pointer() {
    // Given a slider
    let mut window = a_large_window_with(Pane::Fields);
    let slider = window.find_by_role("slider", "Volume").unwrap();
    let [x, y, _, height] = slider.rect;

    // When its left end is pressed
    window.pointer_down(x + 8.0, y + height / 2.0);
    window.pointer_up(x + 8.0, y + height / 2.0);
    settle(&mut window);

    // Then it is silent
    assert!(gallery(&window).volume.get().abs() < 0.001);
}

#[test]
fn names_every_icon_button_for_the_pointer_too() {
    // Given a button that is only an icon
    let mut window = a_large_window_with(Pane::Buttons);
    let button = window.find_by_role("button", "Shuffle songs").unwrap();
    let [x, y, width, height] = button.rect;

    // When the pointer rests on it
    window.pointer_move(x + width / 2.0, y + height / 2.0);
    settle(&mut window);

    // Then its name is shown beside it
    let help = window.help_tooltip().map(|(help, _)| help.to_owned());
    assert_eq!(help.as_deref(), Some("Shuffle songs"));
}

#[test]
fn runs_what_a_notice_offers_and_closes_it() {
    // Given a notice with something to do
    let mut window = a_window_of(SMALLEST_WINDOW, crate::launch::still());
    window.update(|state, tx| {
        let notice = Notice::new(Glyph::WifiOff, "Couldn't play");
        let retry = |state: &mut State, _: &mut rune::Tx| {
            state.navigation.select_tab(Tab::Settings);
        };
        state.notices.show(notice.action("Retry", retry), tx);
    });
    settle(&mut window);

    // When its button is pressed
    press(&mut window, "button", "Retry");

    // Then it was done, and the notice is gone
    assert_eq!(window.state.navigation.tab(), Tab::Settings);
    assert!(window.state.notices.current().is_none());
}

#[test]
fn puts_the_keyboard_in_the_search_and_takes_it_out_again() {
    // Given the app
    let mut window = a_window_of(SMALLEST_WINDOW, crate::launch::still());
    let find = KeyEvent {
        key: Key::Command('f'),
        mods: Mods::NONE,
    };
    let escape = KeyEvent {
        key: Key::Escape,
        mods: Mods::NONE,
    };

    // When the search is opened and left with the keyboard
    window.update(|state, tx| {
        handle_key(state, &find, tx);
    });
    let was_open = window.state.navigation.search() == SearchBar::Open;
    window.update(|state, tx| {
        handle_key(state, &escape, tx);
    });

    // Then it was open in between
    assert!(was_open);
    assert_eq!(window.state.navigation.search(), SearchBar::Closed);
}

#[test]
fn changes_no_page_unseen() {
    // Given a question over the page
    let mut window = a_window_of(SMALLEST_WINDOW, crate::launch::still());
    let to_playlists = KeyEvent {
        key: Key::Command('3'),
        mods: Mods::NONE,
    };
    window.state.crash_report.found = Some("report".to_owned());

    // When the keys for another tab are pressed before and after it is answered
    let press_keys = |state: &mut State, tx: &mut rune::Tx| {
        handle_key(state, &to_playlists, tx);
    };
    window.update(press_keys);
    let behind = window.state.navigation.tab();
    window.state.crash_report.found = None;
    window.update(press_keys);

    // Then the page changed only when it could be seen
    assert_eq!(behind, Tab::Home);
    assert_eq!(window.state.navigation.tab(), Tab::Playlists);
}

/// Where the words of a page are, without those on the record itself.
fn words_of(window: &Window) -> Vec<ElementInfo> {
    let on_record = Tab::ALL.map(Tab::label);
    window
        .elements()
        .into_iter()
        .filter(|element| {
            let text = element.text.as_deref();
            text.is_some_and(|text| !text.is_empty() && !on_record.contains(&text))
        })
        .collect()
}

const PANES_WITHOUT_A_CARD: [Pane; 9] = [
    Pane::Buttons,
    Pane::Fields,
    Pane::Settings,
    Pane::Words,
    Pane::ListMessage,
    Pane::Beginning,
    Pane::Failure,
    Pane::Search,
    Pane::Player,
];

fn overlap(one: [f32; 4], other: [f32; 4]) -> bool {
    let [x, y, width, height] = one;
    let [other_x, other_y, other_width, other_height] = other;
    x < other_x + other_width
        && other_x < x + width
        && y < other_y + other_height
        && other_y < y + height
}

#[test]
fn never_lays_words_over_other_words_or_cuts_them_short() {
    // Given every pane without a card over it, in the smallest window
    let panes = PANES_WITHOUT_A_CARD;

    // When their words are laid out
    let laid_out = panes.map(|pane| words_of(&a_window_with(pane)));

    // Then no two words share a place, and none ends in dots
    let clashes = laid_out.iter().flat_map(|words| {
        words.iter().enumerate().filter(|(index, word)| {
            let mut later = words.iter().skip(index + 1);
            word.text_cut || later.any(|other| overlap(word.rect, other.rect))
        })
    });
    let clashes: Vec<_> = clashes.map(|(_, word)| word.text.clone()).collect();
    assert_eq!(clashes, []);
}

#[test]
fn keeps_words_clear_of_the_record() {
    // Given every pane without a card over it, in the smallest window
    let panes = PANES_WITHOUT_A_CARD;

    // When their words are laid out
    let words: Vec<ElementInfo> = panes
        .into_iter()
        .flat_map(|pane| words_of(&a_window_with(pane)))
        .collect();

    // Then none starts within ten of the record's rim, and none runs out of the window
    let clear = crate::shell::layout::RAIL_PEAK + 10.0;
    let outside = words
        .iter()
        .filter(|word| word.rect[0] < clear || word.rect[0] + word.rect[2] > SMALLEST_WINDOW.0);
    assert_eq!(outside.count(), 0);
    assert!(words.len() > 40);
}
