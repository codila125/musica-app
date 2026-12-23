//! Changing the theme: the sun rises over the window in the new one, then the app is there in it.

use rune::{El, Transition, Tx, el};

use crate::state::State;
use crate::ui::motion::{Motion, REDUCED_FADE, arrive, travel};
use crate::ui::palette::{Ink, PaletteName, ThemePreference};
use crate::ui::picture_files::Material;
use crate::ui::theme::Theme;

const RISING_SECONDS: f64 = 0.9;
/// Lets the app draw itself in the new theme while it is still covered.
const SETTLING_SECONDS: f64 = 0.05;
const UNCOVER: std::time::Duration = std::time::Duration::from_millis(320);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Reveal {
    pub palette: PaletteName,
    phase: Phase,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Phase {
    Covering { until: f64 },
    Settling { until: f64 },
}

impl State {
    pub fn set_theme(&mut self, preference: ThemePreference) {
        self.appearance.preference = preference;
        self.prefer(|preferences| preferences.theme = preference);
    }

    /// A swatch was pressed while `shown` was on screen.
    pub fn choose_theme(
        &mut self,
        (palette, shown): (PaletteName, PaletteName),
        motion: Motion,
        tx: &mut Tx,
    ) {
        if palette == shown {
            self.set_theme(ThemePreference::Named(palette));
            return;
        }
        let seconds = match motion {
            Motion::Full => RISING_SECONDS,
            Motion::Reduced => REDUCED_FADE.as_secs_f64(),
        };
        let until = tx.clock() + seconds;
        self.settings.reveal = Some(Reveal {
            palette,
            phase: Phase::Covering { until },
        });
        tx.wake_at(until);
    }

    pub fn advance_reveal(&mut self, now: f64, tx: &mut Tx) -> bool {
        let Some(reveal) = self.settings.reveal else {
            return false;
        };
        match reveal.phase {
            Phase::Covering { until } if now >= until => {
                self.set_theme(ThemePreference::Named(reveal.palette));
                let until = now + SETTLING_SECONDS;
                self.settings.reveal = Some(Reveal {
                    phase: Phase::Settling { until },
                    ..reveal
                });
                tx.wake_at(until);
                true
            }
            Phase::Settling { until } if now >= until => {
                self.settings.reveal = None;
                true
            }
            _ => false,
        }
    }

    pub fn reveal_overlay(&self, theme: &Theme, window: (f32, f32)) -> Option<El> {
        let next = theme.in_palette(self.settings.reveal?.palette);
        // Large enough to hide the whole window from its middle.
        let size = window.0.hypot(window.1);
        let corner = ((window.0 - size) / 2.0, (window.1 - size) / 2.0);
        let (arriving, rising) = match theme.motion {
            Motion::Full => (
                Transition {
                    removal: Transition::opacity().removal,
                    ..Transition::offset(0.0, f32::midpoint(window.1, size))
                },
                travel(std::time::Duration::from_secs_f64(RISING_SECONDS)),
            ),
            Motion::Reduced => (Transition::opacity(), arrive(REDUCED_FADE)),
        };
        let sun = next
            .disc(Material::Cloth, size)
            .fill(next.color(Ink::Background))
            .absolute(corner.0, corner.1)
            .transition(arriving)
            .transition_motion(rising, theme.motion.or_fade(arrive(UNCOVER)));
        let cover = el()
            .key("theme reveal")
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .on_press(|_: &mut Self, _: &mut Tx| {})
            .transition(Transition::opacity())
            .transition_motion(arrive(REDUCED_FADE), theme.motion.or_fade(arrive(UNCOVER)))
            .child(sun);
        Some(cover)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::testing::Bench;

    fn choose(bench: &mut Bench, palette: PaletteName, motion: Motion) {
        let shown = PaletteName::Sunset;
        bench
            .state
            .choose_theme((palette, shown), motion, &mut Tx::at(0.0));
    }

    #[test]
    fn switches_only_once_the_window_is_covered() {
        // Given the sunset theme
        let mut bench = Bench::new();
        choose(&mut bench, PaletteName::Night, Motion::Full);

        // When the sun is half way, then all the way
        bench.state.advance_reveal(0.5, &mut Tx::at(0.5));
        let halfway = bench.state.preferences.theme;
        bench.state.advance_reveal(0.9, &mut Tx::at(0.9));

        // Then the theme changes at the end
        assert_eq!(halfway, ThemePreference::System);
        assert_eq!(
            bench.state.preferences.theme,
            ThemePreference::Named(PaletteName::Night)
        );
        bench.state.advance_reveal(1.0, &mut Tx::at(1.0));
        assert!(bench.state.settings.reveal.is_none());
    }

    #[test]
    fn only_fades_briefly_when_movement_is_unwanted() {
        // Given reduced motion
        let mut bench = Bench::new();
        choose(&mut bench, PaletteName::Dusk, Motion::Reduced);

        // When the short fade is over
        bench.state.advance_reveal(0.15, &mut Tx::at(0.15));

        // Then the theme has changed
        assert_eq!(
            bench.state.appearance.preference,
            ThemePreference::Named(PaletteName::Dusk)
        );
    }

    #[test]
    fn keeps_the_shown_theme_without_a_show() {
        // Given the sunset theme on screen
        let mut bench = Bench::new();

        // When its own swatch is pressed
        choose(&mut bench, PaletteName::Sunset, Motion::Full);

        // Then it is chosen at once
        assert!(bench.state.settings.reveal.is_none());
        assert_eq!(
            bench.state.preferences.theme,
            ThemePreference::Named(PaletteName::Sunset)
        );
    }
}
