//! A tab's icon. Its solid part fills in and moves when the tab opens.

use std::f64::consts::PI;
use std::sync::LazyLock;
use std::time::Duration;

use rune::{Anim, AnimExt, Beat, Curve, Easing, Edge, El, Sequence, Transition, el};

use super::tabs::{IconMotion, IconPart, Tab};
use crate::ui::motion::{ARRIVE, Motion, arrive};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::Theme;

const ICON_SIZE: f32 = 27.0;
const ARRIVAL_SECONDS: f64 = 0.64;
const STAGGER_SECONDS: f64 = 0.07;
const FADE_SECONDS: f32 = 0.2;

const RISE_DISTANCE: f32 = 5.0;
const DROP_DISTANCE: f32 = -6.0;
const LAND_DISTANCE: f32 = -7.0;
/// How far the landing record swings to each side.
const SWING: f32 = 16.0 * std::f32::consts::PI / 180.0;
const HALF_SWINGS: f64 = 3.0;

const LAST_BEAT: Beat = Beat::new(ARRIVAL_SECONDS).easing(ARRIVE);
static RISE_BEATS: [Beat; 2] = [Beat::new(0.0).translate(0.0, RISE_DISTANCE), LAST_BEAT];
static DROP_BEATS: [Beat; 2] = [Beat::new(0.0).translate(0.0, DROP_DISTANCE), LAST_BEAT];
static TURN_BEATS: [Beat; 2] = [
    Beat::new(0.0).rotate(-std::f32::consts::FRAC_PI_2),
    LAST_BEAT,
];
static LAND_BEATS: LazyLock<Vec<Beat>> = LazyLock::new(landing);

/// The landing record comes down while its swing dies out, which no single curve describes.
#[expect(
    clippy::cast_possible_truncation,
    reason = "a picture's place needs no more than an f32 holds"
)]
fn landing() -> Vec<Beat> {
    const STEPS: u8 = 24;
    (0..=STEPS)
        .map(|step| {
            let share = f64::from(step) / f64::from(STEPS);
            let arrived = f64::from(ARRIVE.eval(share as f32));
            let left = (1.0 - arrived) as f32;
            Beat::new(share * ARRIVAL_SECONDS)
                .translate(0.0, LAND_DISTANCE * left)
                .rotate((arrived * PI * HALF_SWINGS).sin() as f32 * SWING * left)
                .easing(Easing::LINEAR)
        })
        .collect()
}

/// `openings` counts the changes of tab that led to this one being open; the first tab of a
/// launch is simply there. `None` while another tab is open.
pub fn nav_icon(theme: &Theme, tab: Tab, openings: Option<u32>) -> El {
    let ink = ink_when(openings.is_some());
    let still = tab
        .still_glyph()
        .map(|glyph| theme.glyph(glyph, ICON_SIZE, ink));
    let parts = tab
        .icon_parts()
        .iter()
        .map(|part| moving_part(theme, *part, openings));
    el().size(ICON_SIZE, ICON_SIZE)
        .children(still)
        .children(parts)
}

const fn ink_when(is_open: bool) -> Ink {
    if is_open {
        Ink::OnRecordSelected
    } else {
        Ink::OnRecord
    }
}

fn moving_part(theme: &Theme, part: IconPart, openings: Option<u32>) -> El {
    let is_open = openings.is_some();
    let fade = Curve::tween(FADE_SECONDS, Easing::LINEAR);
    let layer = |glyph: Glyph, ink: Ink, is_shown: bool| {
        theme
            .glyph(glyph, ICON_SIZE, ink)
            .absolute(0.0, 0.0)
            .opacity(if is_shown { 1.0 } else { 0.0 })
            .opacity_motion(fade)
    };
    let outline = layer(
        part.glyph,
        ink_when(is_open),
        !is_open || part.open_glyph.is_none(),
    );
    let filled = part
        .open_glyph
        .map(|glyph| layer(glyph, Ink::OnRecordSelected, is_open));
    let icon = el()
        .absolute(0.0, 0.0)
        .size(ICON_SIZE, ICON_SIZE)
        .child(outline)
        .children(filled);
    match openings {
        Some(count) if count > 0 && theme.motion == Motion::Full => arriving(icon, part, count),
        _ => icon.key(format!("{:?}", part.glyph)),
    }
}

/// Plays the part's movement once. A new key for every opening makes it play again.
fn arriving(icon: El, part: IconPart, count: u32) -> El {
    let delay = f64::from(part.order) * STAGGER_SECONDS;
    let play = |beats: &'static [Beat]| Sequence::new(beats).delay(delay);
    let moving = match part.motion {
        IconMotion::Rise => icon.sequence(play(&RISE_BEATS)),
        IconMotion::Drop => icon.sequence(play(&DROP_BEATS)),
        IconMotion::Turn => icon.sequence(play(&TURN_BEATS)),
        IconMotion::Land => icon.sequence(play(&LAND_BEATS)),
        IconMotion::Draw => {
            let stagger = Duration::from_secs_f64(delay).as_secs_f32();
            let drawing = arrive(Duration::from_secs_f64(ARRIVAL_SECONDS)).delay(stagger);
            return icon
                .key(format!("{:?} {count}", part.glyph))
                .transition(Transition::asymmetric(
                    Transition::reveal(Edge::Leading),
                    Transition::none(),
                ))
                .transition_motion(drawing, Anim::INSTANT);
        }
    };
    moving
        .key(format!("{:?} {count}", part.glyph))
        .transition(Transition::none())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lands_level_after_swinging_to_both_sides() {
        // Given the movement of the landing record
        let beats = landing();

        // When its swing is followed from start to end
        let widest = beats.iter().map(|beat| beat.rotate).fold(0.0, f32::max);
        let last = beats.last().copied().expect("the record lands");

        // Then it swings visibly, and ends still and in place
        assert!(widest > 0.05);
        assert!(last.rotate.abs() < 0.001);
        assert!(last.translate[1].abs() < 0.001);
    }
}
