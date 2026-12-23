//! Three small bars that mark the song that plays.

use rune::{Beat, El, LoopSpec, Sequence, el, row};

use super::song_queue::SongPlay;
use crate::ui::picture_files::Material;
use crate::ui::theme::Theme;

/// One dance of all bars.
const DANCE_SECONDS: f64 = 8.4;
const LOWEST_SCALE: f32 = 0.4;
const BAR_WIDTH: f32 = 3.5;
const BAR_GAP: f32 = 3.0;
const HEIGHT: f32 = 17.0;

const fn beats<const STOPS: usize>() -> [Beat; STOPS] {
    let mut beats = [Beat::new(0.0); STOPS];
    let mut stop = 0_u8;
    let mut rest: &mut [Beat] = &mut beats;
    while let [beat, others @ ..] = rest {
        let at = DANCE_SECONDS * stop as f64 / (STOPS - 1) as f64;
        let scale = if stop.is_multiple_of(2) {
            1.0
        } else {
            LOWEST_SCALE
        };
        *beat = Beat::new(at).scale(scale);
        stop += 1;
        rest = others;
    }
    beats
}

/// Different numbers of beats in one dance, so the bars never move together.
static LEFT: [Beat; 21] = beats();
static MIDDLE: [Beat; 17] = beats();
static RIGHT: [Beat; 19] = beats();

/// They dance while the song plays and rest otherwise.
pub fn playing_bars(theme: &Theme, play: SongPlay) -> El {
    let is_playing = play == SongPlay::Playing;
    let bar = |height: f32, beats: &'static [Beat]| {
        let bar = theme
            .surface(Material::SunSmall, BAR_WIDTH / 2.0)
            .size(BAR_WIDTH, height)
            .origin(0.5, 1.0);
        if is_playing {
            let dance = LoopSpec::sequence(Sequence::new(beats).repeating());
            theme.motion.ambient(bar, dance)
        } else {
            bar
        }
    };
    let bars = row()
        .h(HEIGHT)
        .items_end()
        .justify_center()
        .gap(BAR_GAP)
        .child(bar(9.0, &LEFT))
        .child(bar(17.0, &MIDDLE))
        .child(bar(12.0, &RIGHT));
    el().role("img")
        .label(if is_playing { "Playing" } else { "Paused" })
        .child(bars)
}
