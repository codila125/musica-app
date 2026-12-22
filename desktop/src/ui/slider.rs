//! A line to drag along, such as the volume: a sun on a strip of the palette's material.

use rune::{Cursor, El, Tx, el, row};

use super::palette::Ink;
use super::picture_files::Material;
use super::theme::Theme;

const SLIDER_HEIGHT: f32 = 28.0;
const LINE_HEIGHT: f32 = 5.0;
const SUN_SIZE: f32 = 16.0;
/// How far one arrow key moves it.
pub const STEP: f32 = 0.05;

/// How far along its line a slider is, always from 0 to 1.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Share(f32);

impl Share {
    pub const fn new(share: f32) -> Self {
        Self(if share.is_finite() {
            share.clamp(0.0, 1.0)
        } else {
            0.0
        })
    }

    pub const fn get(self) -> f32 {
        self.0
    }

    /// Where a pointer at `x` puts the middle of the sun on a slider `width` wide.
    fn at_pointer(x: f32, width: f32) -> Self {
        Self::new((x - SUN_SIZE / 2.0) / (width - SUN_SIZE))
    }

    pub fn moved_by_steps(self, steps: i16) -> Self {
        Self::new(f32::from(steps).mul_add(STEP, self.0))
    }
}

/// A slider as wide as its parent. `label` is for screen readers, and its key.
#[derive(Clone, Copy, Debug)]
pub struct Slider<'a> {
    pub label: &'a str,
    pub share: Share,
}

impl Slider<'_> {
    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        on_change: impl Fn(&mut S, Share, &mut Tx) + Clone + 'static,
    ) -> El {
        let Self { label, share } = self;
        let (on_drag, on_step) = (on_change.clone(), on_change.clone());
        let row = row()
            .w_full()
            .h_full()
            .items_center()
            .child(
                theme
                    .surface(Material::Primary, LINE_HEIGHT / 2.0)
                    .h(LINE_HEIGHT)
                    .grow(share.get()),
            )
            .child(theme.disc(Material::SunSmall, SUN_SIZE))
            .child(
                el().h(LINE_HEIGHT)
                    .radius(LINE_HEIGHT / 2.0)
                    .fill(theme.color(Ink::Track))
                    .grow(1.0 - share.get()),
            );
        theme
            .focusable(el())
            .key(label.to_owned())
            .role("slider")
            .label(label)
            .w_full()
            .h(SLIDER_HEIGHT)
            .radius(SLIDER_HEIGHT / 2.0)
            .cursor(Cursor::Pointer)
            .hover_brightness(theme.hover_lift())
            .range_value(f64::from(share.get()), 0.0, 1.0)
            .range_step(f64::from(STEP))
            .on_drag(move |state: &mut S, drag, tx| {
                on_drag(state, Share::at_pointer(drag.x, drag.w), tx);
            })
            .on_step(move |state: &mut S, steps, tx| {
                let steps = i16::try_from(steps).unwrap_or_default();
                on_step(state, share.moved_by_steps(steps), tx);
            })
            .on_set_value(move |state: &mut S, value, tx| {
                #[expect(
                    clippy::cast_possible_truncation,
                    reason = "a share of a slider needs no more than an f32 holds"
                )]
                on_change(state, Share::new(value as f32), tx);
            })
            .child(row)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stays_between_its_ends() {
        // Given shares from outside the line, and one that is no number
        let shares = [-0.4, 0.4, 7.0, f32::NAN];

        // When sliders are made of them
        let kept = shares.map(|share| Share::new(share).get());

        // Then they stop at the ends
        assert_eq!(kept, [0.0, 0.4, 1.0, 0.0]);
    }

    #[test]
    fn follows_the_pointer() {
        // Given a slider 116 wide, whose sun can travel 100
        let width = SUN_SIZE + 100.0;

        // When the pointer presses the left end, the middle and beyond the right end
        let shares = [0.0, width / 2.0, width + 40.0].map(|x| Share::at_pointer(x, width));

        // Then the sun is there, and no further than the end
        assert_eq!(shares, [Share(0.0), Share(0.5), Share(1.0)]);
    }

    #[test]
    fn moves_a_little_for_each_arrow_key() {
        // Given a slider in the middle
        let share = Share::new(0.5);

        // When it is moved one step up and far down
        let moved = [share.moved_by_steps(1), share.moved_by_steps(-40)];

        // Then it moves by a step and stops at the end
        assert_eq!(moved, [Share(0.55), Share(0.0)]);
    }
}
