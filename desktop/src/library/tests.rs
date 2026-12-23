//! What a listener sees and does on the pages, in a window that is never shown.

use rune::{Env, Key, KeyEvent, Mods, Runtime};

use super::demo::{self, SCENES};
use crate::music::SourceKind;
use crate::player::QueueOrigin;
use crate::shell::layout::TITLE_STRIP;
use crate::shell::route::Route;
use crate::state::State;
use crate::{WINDOW_SIZE, poll, view};

type Window = Runtime<State>;

const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);
const HOME_LIST: &str = "songs at home";
const MENU: &str = "Actions for Blue Hour";

fn a_window_with(scene: &str) -> Window {
    let mut state = crate::launch::still();
    let (_, prepare) = SCENES.iter().find(|(name, _)| *name == scene).unwrap();
    prepare(&mut state);
    let mut window = Runtime::new(state, view, WINDOW_SIZE, Env::new(true, 2.0));
    settle(&mut window);
    window
}

fn settle(window: &mut Window) {
    for _ in 0..180 {
        window.frame(1.0 / 60.0);
    }
}

fn press_key(window: &mut Window, key: Key, mods: Mods) {
    window.key(KeyEvent { key, mods });
    settle(window);
}

fn is_menu_open(window: &Window, name: &str) -> bool {
    !window.find_all_by_role("dialog", name).is_empty()
}

fn playing(window: &Window) -> &str {
    let player = window.state.playback.player();
    player.current_track().map_or("", |track| &track.id)
}

fn focus_first_song(window: &mut Window) {
    window.update(|_, tx| tx.focus("song song 0 entry 0", true));
    settle(window);
}

#[test]
fn returns_to_the_place_a_list_was_left_at() {
    // Given Home scrolled down
    let mut window = a_window_with("home-sunset");
    window.wheel(700.0, 500.0, -600.0);
    settle(&mut window);
    let place = window.scroll_offset_f64(HOME_LIST).unwrap().1;
    assert!(place > 100.0);

    // When an album is opened and left again
    let target = window.state.target("low", "Low").unwrap();
    window.update(|state, _| state.open_page(Route::Album(target)));
    settle(&mut window);
    window.update(|state, _| {
        state.go_back();
    });
    settle(&mut window);

    // Then the list is where it was
    let after = window.scroll_offset_f64(HOME_LIST).unwrap().1;
    assert!((after - place).abs() < 1.0);
}

#[test]
fn moves_through_songs_with_the_arrows_and_plays_with_return() {
    // Given Home with the keyboard on its first song
    let mut window = a_window_with("home-sunset");
    focus_first_song(&mut window);

    // When the listener goes right, down two rows and left, and presses Return
    for key in [Key::Right, Key::Down, Key::Down, Key::Left, Key::Enter] {
        press_key(&mut window, key, Mods::NONE);
    }

    // Then the song two rows below the first plays
    assert_eq!(playing(&window), "song 4");
}

#[test]
fn opens_the_menu_of_a_song_with_the_keyboard() {
    // Given Home with the keyboard on its first song
    let mut window = a_window_with("home-sunset");
    focus_first_song(&mut window);

    // When Shift and F10 are pressed
    press_key(
        &mut window,
        Key::Function(10),
        Mods {
            shift: true,
            ..Mods::NONE
        },
    );
    let was_open = is_menu_open(&window, MENU);
    press_key(&mut window, Key::Escape, Mods::NONE);

    // Then its menu opens, and Escape closes it
    assert!(was_open);
    assert!(!is_menu_open(&window, MENU));
}

#[test]
fn opens_the_menu_of_a_song_at_the_pointer() {
    // Given Home
    let mut window = a_window_with("home-sunset");

    // When the first song is pressed with the other button
    let height = TITLE_STRIP + 156.0;
    window.secondary_down(400.0, height);
    window.secondary_up(400.0, height);
    settle(&mut window);

    // Then its menu opens where the pointer is
    let menu = window.find_by_role("dialog", MENU).unwrap();
    assert!((menu.rect[0] - 400.0).abs() < 1.0);
}

#[test]
fn lines_a_song_up_from_its_menu() {
    // Given the menu of a song, while another plays
    let mut window = a_window_with("song-menu");

    // When it is to play next
    window.click_by_role("menuitem", "Play next");
    settle(&mut window);

    // Then the menu is closed and the song is up next
    let upcoming = window.state.playback.player().upcoming();
    assert_eq!(upcoming.first().unwrap().id, "song 3");
    assert!(!is_menu_open(
        &window,
        "Actions for Half Asleep in the Garden"
    ));
}

#[test]
fn draws_nothing_while_nothing_plays_or_moves() {
    // Given Home with its song paused
    let mut window = a_window_with("home-sunset");
    window.update(|state, _| state.press_play(&SONGS));

    // When everything has settled
    settle(&mut window);

    // Then no more frames are asked for
    assert!(!window.animating());
    assert_eq!(window.next_wake(), None);
}

#[test]
fn searches_for_what_is_typed_and_leaves_with_escape() {
    // Given Home with its search open
    let mut window = a_window_with("home-sunset");
    window.click_by_role("button", "Search");
    settle(&mut window);

    // When a word is typed, and then Escape is pressed
    press_key(&mut window, Key::Text("sea".to_owned()), Mods::NONE);
    window.update(|state, tx| {
        poll(state, tx.clock(), tx);
    });
    let query = window.state.library.search.query().to_owned();
    press_key(&mut window, Key::Escape, Mods::NONE);

    // Then it was searched for after a pause, and the words of the page are back
    assert_eq!(query, "sea");
    assert_eq!(window.state.library.search.query(), "");
    assert!(!window.find_all_by_role("tab", "Albums").is_empty());
}

#[test]
fn lets_the_songs_of_a_page_arrive_after_its_title() {
    // Given an album that has just been opened from Home
    let mut window = a_window_with("home-sunset");
    window.update(|state, _| demo::open_album(state));
    let opacity_of = |window: &Window, name: &str| {
        let element = window.find_by_role("button", name).unwrap();
        element.opacity
    };
    let song = "Ferry to Nowhere, The Quiet Hours";

    // When a moment has passed, and then a longer while
    for _ in 0..13 {
        window.frame(1.0 / 60.0);
    }
    let early = ["Play Low Tide", song].map(|name| opacity_of(&window, name));
    settle(&mut window);

    // Then the top was there first, and the song followed
    assert!(early[0] > 0.9 && early[1] < 0.1);
    assert!(opacity_of(&window, song) > 0.99);
}
