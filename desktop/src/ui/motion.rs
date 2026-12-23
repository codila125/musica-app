//! How things move: quick to arrive, soft to travel, with a small overshoot for the sun.

use std::time::Duration;

use rune::{Anim, AnimExt, Curve, Easing, El, Live, LoopSpec, Spring, Transition};

/// For things arriving: quick at first, very slow at the end.
pub const ARRIVE: Easing = Easing::cubic(0.16, 1.0, 0.3, 1.0);
/// For things travelling between two places.
pub const TRAVEL: Easing = Easing::cubic(0.65, 0.0, 0.35, 1.0);

/// Steps a second for decorations that never stop: slow movement needs few, and each costs power.
const AMBIENT_STEPS_PER_SECOND: f32 = 12.0;

pub const REDUCED_FADE: Duration = Duration::from_millis(150);

const RISE: Duration = Duration::from_millis(420);
const RISE_DISTANCE: f32 = 14.0;
const PRESS_IN: Duration = Duration::from_millis(90);
const PRESS_OUT: Duration = Duration::from_millis(170);
const PRESSED_SCALE: f32 = 0.94;

/// Whether things may travel, or only fade in place.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Motion {
    #[default]
    Full,
    Reduced,
}

/// How something fades in while lifting into place.
#[derive(Clone, Copy, Debug)]
pub struct Rise {
    pub delay: Duration,
    pub duration: Duration,
    pub distance: f32,
}

impl Default for Rise {
    fn default() -> Self {
        Self {
            delay: Duration::ZERO,
            duration: RISE,
            distance: RISE_DISTANCE,
        }
    }
}

impl Rise {
    /// Waits its turn, so things in a group follow each other.
    pub fn after(delay: Duration) -> Self {
        Self {
            delay,
            ..Self::default()
        }
    }
}

pub fn arrive(duration: Duration) -> Anim {
    Curve::tween(duration.as_secs_f32(), ARRIVE).into()
}

pub fn travel(duration: Duration) -> Anim {
    Curve::tween(duration.as_secs_f32(), TRAVEL).into()
}

/// Kept for the sun, icons, hearts and switches.
pub fn overshoot() -> Anim {
    Spring::from_stiffness_damping(170.0, 13.0, 0.9).into()
}

fn fade() -> Anim {
    Curve::tween(REDUCED_FADE.as_secs_f32(), Easing::LINEAR).into()
}

impl Motion {
    /// The curve to use where something travels, or a short fade when movement is unwanted.
    pub fn or_fade(self, animation: Anim) -> Anim {
        match self {
            Self::Full => animation,
            Self::Reduced => fade(),
        }
    }

    /// Lets an element fade and lift into place once, when it first appears, and fade away again.
    pub fn rise(self, element: El, rise: Rise) -> El {
        let transition = match self {
            Self::Full => Transition::opacity().combined(Transition::offset(0.0, rise.distance)),
            Self::Reduced => Transition::opacity(),
        };
        let enter = self.or_fade(arrive(rise.duration).delay(rise.delay.as_secs_f32()));
        element
            .transition(transition)
            .transition_motion(enter, fade())
    }

    /// Keeps a decoration moving slowly for as long as it can be seen, or leaves it still when
    /// movement is unwanted.
    pub fn ambient(self, element: El, movement: LoopSpec) -> El {
        match self {
            Self::Full => element.looping(movement.fps(AMBIENT_STEPS_PER_SECOND)),
            Self::Reduced => element,
        }
    }

    /// Turns an element to an angle that changes by itself, or leaves it straight when movement
    /// is unwanted.
    pub fn turn(self, element: El, angle: &Live<f32>) -> El {
        match self {
            Self::Full => element.live_rotation(angle),
            Self::Reduced => element,
        }
    }

    /// Lets an element give a little under the pointer.
    pub fn press(self, element: El) -> El {
        match self {
            Self::Full => element
                .press_scale(PRESSED_SCALE)
                .press_motion(arrive(PRESS_IN), arrive(PRESS_OUT)),
            Self::Reduced => element.press_brightness(0.8),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_travel_with_a_short_fade_when_movement_is_unwanted() {
        // Given something that would take a second to arrive
        let animation = arrive(Duration::from_secs(1));

        // When movement is unwanted
        let reduced = Motion::Reduced.or_fade(animation);

        // Then it is the short fade instead
        assert_eq!(reduced, fade());
        assert_eq!(Motion::Full.or_fade(animation), animation);
    }
}
