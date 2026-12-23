use std::time::{Duration, Instant};

use super::*;
use crate::ui::palette::PaletteName;
use crate::ui::picture_files::Glyph;

fn an_order(address: &str) -> Order {
    Order {
        address: address.to_owned(),
        size: 192,
    }
}

fn a_picture() -> Vec<u8> {
    Glyph::Play.bytes(PaletteName::Night).to_vec()
}

fn a_shelf_with(addresses: &[&str]) -> Mutex<Shelf> {
    let mut shelf = Shelf::default();
    for address in addresses {
        shelf.ask(an_order(address));
    }
    shelf.workers = 1;
    Mutex::new(shelf)
}

#[test]
fn asks_jellyfin_for_a_cover_that_fills_the_space() {
    // Given a small Jellyfin cover
    let address = "https://jf/Items/1/Images/Primary?fillHeight=88&fillWidth=88&ApiKey=tok";

    // When it is needed 465 pixels wide
    let sized = sized_address(address, picture_size(465.0));

    // Then both sides grow and the rest stays
    let expected = "https://jf/Items/1/Images/Primary?fillHeight=480&fillWidth=480&ApiKey=tok";
    assert_eq!(sized, expected);
}

#[test]
fn asks_subsonic_for_the_smallest_cover_that_fits() {
    // Given a small Subsonic cover
    let address = "https://sonic/rest/getCoverArt.view?id=c1&size=88&u=me";

    // When it is needed for a row
    let sized = sized_address(address, picture_size(126.0));

    // Then the smallest size that fits is used
    let expected = "https://sonic/rest/getCoverArt.view?id=c1&size=192&u=me";
    assert_eq!(sized, expected);
}

#[test]
fn stops_at_the_largest_size() {
    // Given a cover wider than any prepared size
    let pixels = 2000.0;

    // When it is asked for
    let sized = sized_address("https://sonic/cover?size=88", picture_size(pixels));

    // Then the largest one is used
    assert_eq!(sized, "https://sonic/cover?size=960");
}

#[test]
fn leaves_covers_saved_on_the_computer_alone() {
    // Given a downloaded cover
    let address = "file:///music/cover-88.jpg";

    // When it is shown large
    let sized = sized_address(address, 960);

    // Then its address does not change
    assert_eq!(sized, address);
}

#[test]
fn fetches_a_cover_shown_twice_only_once() {
    // Given a cover asked for in two places
    let shelf = a_shelf_with(&["a", "a"]);
    let fetched = Mutex::new(Vec::new());
    let fetched = Arc::new(fetched);
    let log = Arc::clone(&fetched);

    // When the worker has nothing left to do
    work(&shelf, &move |address: &str| {
        log.lock().unwrap().push(address.to_owned());
        Some(a_picture())
    });

    // Then it was fetched once
    assert_eq!(*fetched.lock().unwrap(), ["a"]);
    assert_eq!(open(&shelf).workers, 0);
}

#[test]
fn gets_the_cover_asked_for_last_first() {
    // Given covers asked for while scrolling
    let shelf = a_shelf_with(&["above", "in view"]);

    // When a worker takes the next one
    let next = open(&shelf).next_wanted().map(|order| order.address);

    // Then it is what is in view now
    assert_eq!(next.as_deref(), Some("in view"));
}

#[test]
fn keeps_a_cover_that_cannot_be_fetched_empty_until_told_to_try_again() {
    // Given a cover the server did not send
    let shelf = a_shelf_with(&["a"]);
    work(&shelf, &|_: &str| None);
    let pixels = open(&shelf).ask(an_order("a"));
    let was_wanted = open(&shelf).wanted.len();

    // When the server is back
    open(&shelf).forget_missing();
    open(&shelf).ask(an_order("a"));

    // Then only now is it wanted again
    assert_eq!(pixels.size(), (0, 0));
    assert_eq!((was_wanted, open(&shelf).wanted.len()), (0, 1));
}

#[test]
fn lets_go_of_the_covers_not_seen_for_the_longest() {
    // Given three covers, of which the first was seen again
    let shelf = a_shelf_with(&["a", "b", "c"]);
    work(&shelf, &|_: &str| Some(a_picture()));
    let mut shelf = open(&shelf);
    shelf.start_round();
    shelf.ask(an_order("a"));

    // When there is room for two and a half
    shelf.make_room(an_order("a").bytes() * 5 / 2);

    // Then the one not seen for the longest is gone
    let mut kept: Vec<&str> = shelf.covers.keys().map(|o| o.address.as_str()).collect();
    kept.sort_unstable();
    assert_eq!(kept, ["a", "c"]);
}

#[test]
fn keeps_the_cover_on_screen_however_little_room_there_is() {
    // Given one cover
    let shelf = a_shelf_with(&["a"]);
    work(&shelf, &|_: &str| Some(a_picture()));

    // When there is no room at all
    open(&shelf).make_room(0);

    // Then it stays: letting go of it would only fetch it again
    assert_eq!(open(&shelf).covers.len(), 1);
}

#[test]
fn keeps_every_cover_on_screen_when_they_need_more_room() {
    // Given a cover from before, and two that the window shows now
    let shelf = a_shelf_with(&["before", "a", "b"]);
    work(&shelf, &|_: &str| Some(a_picture()));
    let mut shelf = open(&shelf);
    shelf.start_round();
    shelf.ask(an_order("a"));
    shelf.ask(an_order("b"));

    // When there is room for only one
    shelf.make_room(an_order("a").bytes());

    // Then only the one that is not shown goes
    let mut kept: Vec<&str> = shelf.covers.keys().map(|o| o.address.as_str()).collect();
    kept.sort_unstable();
    assert_eq!(kept, ["a", "b"]);
}

#[test]
fn counts_the_files_it_keeps() {
    // Given two covers with their files, seen before
    let shelf = a_shelf_with(&["a", "b"]);
    work(&shelf, &|_: &str| Some(a_picture()));
    let mut shelf = open(&shelf);
    shelf.start_round();

    // When there is room for their pictures alone
    shelf.make_room(an_order("a").bytes() * 2);

    // Then one of them goes
    assert_eq!(shelf.covers.len(), 1);
}

#[test]
fn does_not_keep_files_that_are_on_this_computer() {
    // Given a cover from a server and one from this computer
    let shelf = a_shelf_with(&["https://sonic/cover", "file:///music/cover.jpg"]);

    // When both have arrived
    work(&shelf, &|_: &str| Some(a_picture()));

    // Then only the server's is kept as a file
    let shelf = open(&shelf);
    assert!(shelf.file(&an_order("https://sonic/cover")).is_some());
    assert!(shelf.file(&an_order("file:///music/cover.jpg")).is_none());
}

#[test]
fn does_not_fetch_a_kept_cover_again() {
    // Given a cover whose picture the graphics card let go of
    let shelf = a_shelf_with(&["a"]);
    work(&shelf, &|_: &str| Some(a_picture()));
    let mut again = open(&shelf);
    again.wanted.push(an_order("a"));
    again.workers = 1;
    drop(again);

    // When it is wanted again while the server is away
    work(&shelf, &|_: &str| None);

    // Then it is shown all the same
    let shelf = open(&shelf);
    assert!(shelf.covers[&an_order("a")].progress == Progress::Shown);
}

#[test]
fn drops_a_cover_that_arrives_after_the_source_changed() {
    // Given a cover on its way
    let shelf = a_shelf_with(&["a"]);
    let order = open(&shelf).next_wanted().unwrap();
    open(&shelf).clear();

    // When it arrives
    open(&shelf).put(&order, decode(a_picture().into(), order.size));

    // Then it is not kept
    assert!(open(&shelf).covers.is_empty());
}

#[test]
fn takes_on_no_more_workers_than_allowed() {
    // Given more covers wanted than there may be workers
    let mut shelf = Shelf::default();
    for index in 0..10 {
        shelf.ask(an_order(&index.to_string()));
    }

    // When workers are taken on for each
    let hired = (0..10).filter(|_| shelf.hire()).count();

    // Then some covers wait
    assert_eq!(hired, MOST_WORKERS);
}

#[test]
fn fills_the_picture_away_from_the_window() {
    // Given a way to fetch covers
    let covers = Covers::new(Arc::new(|_: &str| Some(a_picture())));

    // When one is asked for at the size of a row on a sharp screen
    let pixels = covers.cover("https://sonic/cover?size=88", 48.0, 2.0);
    let deadline = Instant::now() + Duration::from_secs(10);
    while pixels.size() == (0, 0) && Instant::now() < deadline {
        std::thread::yield_now();
    }

    // Then its picture arrives at that size
    assert_eq!(pixels.size(), (192, 192));
}

#[test]
fn does_not_reveal_addresses() {
    // Given covers whose addresses carry a login
    let covers = Covers::new(Arc::new(|_: &str| None));
    covers.cover("https://sonic/cover?u=me&t=secret", 48.0, 1.0);

    // When they are written to a log
    let written = format!("{covers:?}");

    // Then the login is not in it
    assert!(!written.contains("secret"));
}
