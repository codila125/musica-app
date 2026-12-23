//! The player with made-up songs, for pictures of it. Debug builds only.

use std::sync::Arc;
use std::time::Instant;

use rune::Tx;

use super::{Panel, Stage};
use crate::music::{SourceKind, Track};
use crate::platform::audio::{AudioEvent, PlaybackFailure};
use crate::player::QueueOrigin;
use crate::sleep_timer::SleepChoice;
use crate::state::State;
use crate::ui::covers::Covers;
use crate::ui::gallery::Scene;
use crate::ui::palette::{PaletteName, ThemePreference};
use crate::ui::picture_files::Material;

const SONGS: [(&str, &str); 9] = [
    ("Copper Evening", "The Lantern Rooms"),
    ("Slow Tide", "Mara Venn"),
    (
        "Paper Moons over a Very Long Harbour Road",
        "Ostrava Social",
    ),
    ("Undertow", "Mara Venn"),
    ("Salt and Cedar", "Northfield"),
    ("Two Lamps", "The Lantern Rooms"),
    ("Glasshouse", "Ida Calder"),
    ("Low Sun", "Ostrava Social"),
    ("Home by Water", "Northfield"),
];

const LYRICS: &str = "[00:00.00]Copper in the window\n[00:18.00]and the evening coming on\n\
    [00:34.00]\n[00:40.00]We left the radio playing\n[00:52.00]until the light was gone\n\
    [01:04.00]Hold on to the evening, hold on to the sound of the rain\n\
    [01:21.00]Copper in the window\n[01:33.00]and it never came again\n\
    [01:47.00]Every street is a river\n[02:01.00]every river is a song\n\
    [02:20.00]Hold on to the evening\n[02:41.00]it won’t be very long";

fn song(index: usize, (title, artist): (&str, &str)) -> Track {
    Track {
        id: format!("scene {index}"),
        uri: "https://music.example/song".to_owned(),
        title: title.to_owned(),
        artist: Some(artist.to_owned()),
        album: Some("Harbour Lights".to_owned()),
        duration_ms: 214_000,
        artwork_url: Some(format!("https://music.example/cover/{}", index % 2)),
        ..Track::default()
    }
}

fn cover(address: &str) -> Vec<u8> {
    let material = if address.ends_with('0') {
        Material::Sun
    } else {
        Material::Danger
    };
    material.bytes(PaletteName::Dusk).to_vec()
}

pub fn play(state: &mut State, palette: PaletteName) {
    state.appearance.preference = ThemePreference::Named(palette);
    state.covers = Covers::new(Arc::new(|address| Some(cover(address))));
    let origin = QueueOrigin::Songs(SourceKind::Jellyfin);
    let songs: Vec<Track> = SONGS
        .into_iter()
        .enumerate()
        .map(|(index, words)| song(index, words))
        .collect();
    let first = songs.first().cloned();
    state.register_queue(origin.clone(), songs);
    let Some(first) = first else {
        return;
    };
    state.play(|player, now| player.toggle_track(&first, &origin, now));
    state.play(|player, now| player.seek(83.0, now));
    state.now_playing.dial.record_angle.set(0.7);
}

/// Paused, so that every picture of a scene is the same.
fn rest(state: &mut State) {
    state.playback.act(|player| player.pause(Instant::now()));
}

fn open(state: &mut State, panel: Option<Panel>) {
    rest(state);
    state.now_playing.stage = Stage::Full(panel);
}

fn open_lyrics(state: &mut State, words: Option<&str>) {
    open(state, Some(Panel::Lyrics));
    state.put_lyrics(words);
}

fn open_sleep_menu(state: &mut State) {
    rest(state);
    let minutes = SleepChoice::Minutes(30);
    state.play(|player, now| player.start_sleep_timer(minutes, now));
    state.describe_sleep_timer();
    state.now_playing.show_sleep_menu(true);
}

fn fail(state: &mut State) {
    let track_id = "scene 0".to_owned();
    state.hear(AudioEvent::Failed {
        track_id,
        failure: PlaybackFailure::Unreachable,
    });
}

fn lift_a_song(state: &mut State) {
    use rune::Phase::{Down, Move};
    open(state, Some(Panel::Queue));
    let mut tx = Tx::default();
    state.drag_song(1, (Down, 0.0), &mut tx);
    state.drag_song(1, (Move, 95.0), &mut tx);
}

macro_rules! scenes {
    ($($name:literal => $show:expr,)+) => {
        &[$(
            (concat!($name, "-sunset"), |state| { play(state, PaletteName::Sunset); $show(state); }),
            (concat!($name, "-dusk"), |state| { play(state, PaletteName::Dusk); $show(state); }),
            (concat!($name, "-night"), |state| { play(state, PaletteName::Night); $show(state); }),
        )+]
    };
}

pub static SCENES: &[Scene] = scenes! {
    "playing" => rest,
    "playing-moving" => |_: &mut State| {},
    "playing-full" => |state| open(state, None),
    "playing-lyrics" => |state| open_lyrics(state, Some(LYRICS)),
    "playing-plain-lyrics" => |state| open_lyrics(state, Some("Just the words\nwithout their times")),
    "playing-no-lyrics" => |state| open_lyrics(state, None),
    "playing-loading-lyrics" => |state| open(state, Some(Panel::Lyrics)),
    "playing-queue" => |state| open(state, Some(Panel::Queue)),
    "playing-queue-drag" => lift_a_song,
    "playing-sleep-timer" => open_sleep_menu,
    "playing-failure" => fail,
};
