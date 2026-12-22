//! What the launch animation looks like.

use std::time::Duration;

use rune::{El, Transition, col, el, row};

use super::Intro;
use crate::state::State;
use crate::ui::motion::{Motion, Rise, arrive, travel};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::record::{Horizon, HorizonDepth};
use crate::ui::theme::Theme;
use crate::ui::words::Lettering;

const WORD: [&str; 6] = ["m", "u", "s", "i", "c", "a"];
const FIRST_LETTER: Duration = Duration::from_millis(600);
const LETTER_STEP: Duration = Duration::from_millis(55);
const LETTER: Duration = Duration::from_millis(520);
const RISING: Duration = Duration::from_millis(1300);
const FALLING: Duration = Duration::from_millis(750);
const FADING: Duration = Duration::from_millis(220);
const SUN_SIZE: f32 = 256.0;
/// How much of the sun stands above the rim.
const SUN_RISE: f32 = 105.0;
/// Where the word lies, as a share of the window.
const WORD_TOP: f32 = 0.3;
const MOST_RIM_HEIGHT: f32 = 290.0;
const RIM_SHARE: (f32, f32) = (0.64, 0.326);

fn rim_height((width, height): (f32, f32)) -> f32 {
    MOST_RIM_HEIGHT
        .min(width * RIM_SHARE.0)
        .min(height * RIM_SHARE.1)
}

fn word(theme: &Theme, is_leaving: bool) -> El {
    let letters = WORD.iter().zip(0_u32..).map(|(&letter, place)| {
        let rise = Rise {
            delay: FIRST_LETTER + LETTER_STEP * place,
            duration: LETTER,
            ..Rise::default()
        };
        let letter = theme.grained(theme.whole_words(letter, Lettering::Headline, Ink::Text));
        theme
            .motion
            .rise(el().key(format!("letter {place}")).child(letter), rise)
    });
    let row = row().w_full().justify_center().children(letters);
    el().w_full()
        .opacity(if is_leaving { 0.0 } else { 1.0 })
        .opacity_motion(arrive(FADING))
        .child(row)
}

/// The sun rising behind the record, both of which sink away at the end.
fn horizon(theme: &Theme, window: (f32, f32), is_leaving: bool) -> El {
    let height = rim_height(window);
    let drop = if is_leaving { height + SUN_RISE } else { 0.0 };
    let sun = theme
        .disc(Material::Sun, SUN_SIZE)
        .absolute((window.0 - SUN_SIZE) / 2.0, -SUN_RISE)
        .transition(Transition::offset(0.0, SUN_RISE + height))
        .transition_motion(arrive(RISING), arrive(FADING));
    let record = theme.record_horizon(Horizon {
        width: window.0,
        top: 0.0,
        height,
        depth: HorizonDepth::Clear,
    });
    el().pin(Some(0.0), None, Some(0.0), Some(0.0))
        .h(height)
        .offset(0.0, drop)
        .offset_motion(travel(FALLING))
        .transition(Transition::offset(0.0, height))
        .transition_motion(arrive(RISING), arrive(FADING))
        .child(sun)
        .child(record)
}

impl State {
    /// Lies over everything until it is over. A press skips it.
    pub fn intro_overlay(&self, theme: &Theme, window: (f32, f32)) -> Option<El> {
        if self.intro == Intro::Done || theme.motion == Motion::Reduced {
            return None;
        }
        let is_leaving = matches!(self.intro, Intro::Leaving { .. });
        let is_entered = !matches!(self.intro, Intro::Pending | Intro::Starting { .. });
        let show = is_entered.then(|| {
            let words = col()
                .absolute(0.0, window.1 * WORD_TOP)
                .w_full()
                .child(word(theme, is_leaving));
            [horizon(theme, window, is_leaving), words]
        });
        let cloth = theme
            .page_cloth()
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .opacity(if is_leaving { 0.0 } else { 1.0 })
            .opacity_motion(travel(FALLING));
        let layer = el()
            .key("launch intro")
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .transition(Transition::opacity())
            .transition_motion(arrive(FADING), arrive(FADING))
            .on_press(|state: &mut Self, _: &mut rune::Tx| state.intro = Intro::Done)
            .child(cloth)
            .children(show.into_iter().flatten());
        Some(layer)
    }
}
