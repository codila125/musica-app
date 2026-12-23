//! Controls that hold a choice: switches and groups of which one is chosen.

use rune::{El, Tx, el, row};

use super::motion::overshoot;
use super::palette::Ink;
use super::picture_files::Material;
use super::surface::Availability;
use super::theme::Theme;
use super::words::Lettering;

const SWITCH_WIDTH: f32 = 48.0;
const SWITCH_HEIGHT: f32 = 28.0;
const KNOB_SIZE: f32 = 20.0;
const KNOB_INSET: f32 = 4.0;
const KNOB_TRAVEL: f32 = 20.0;

const GROUP_HEIGHT: f32 = 44.0;
const GROUP_RADIUS: f32 = 14.0;
const GROUP_PADDING: f32 = 4.0;
const HIGHLIGHT_RADIUS: f32 = 11.0;

/// Whether a switch is on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SwitchState {
    On,
    Off,
}

impl From<bool> for SwitchState {
    fn from(is_on: bool) -> Self {
        if is_on { Self::On } else { Self::Off }
    }
}

/// A switch. The words that say what it does sit beside it; `label` is for screen readers.
#[derive(Clone, Copy, Debug)]
pub struct Switch<'a> {
    pub label: &'a str,
    pub state: SwitchState,
    pub availability: Availability,
}

impl Switch<'_> {
    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let (track, knob, travel) = match self.state {
            SwitchState::On => (Material::Sun, Material::Disc, KNOB_TRAVEL),
            SwitchState::Off => (Material::Raised, Material::Muted, 0.0),
        };
        let knob = theme
            .disc(knob, KNOB_SIZE)
            .absolute(KNOB_INSET, KNOB_INSET)
            .offset(travel, 0.0)
            .offset_motion(theme.motion.or_fade(overshoot()));
        let track = theme
            .surface(track, SWITCH_HEIGHT / 2.0)
            .size(SWITCH_WIDTH, SWITCH_HEIGHT)
            .child(knob);
        theme
            .pressable(track, self.availability, handler)
            .key(self.label.to_owned())
            .role("switch")
            .label(self.label)
            .checked(self.state == SwitchState::On)
    }
}

/// One of the choices in a group.
#[derive(Clone, Copy, Debug)]
pub struct Segment<Value> {
    pub value: Value,
    pub label: &'static str,
}

/// A few choices side by side, with the chosen one on a sun-coloured piece that slides along.
#[derive(Clone, Copy, Debug)]
pub struct SegmentedChoice<'a, Value> {
    /// Said by screen readers for the whole group, and its key.
    pub label: &'a str,
    pub segments: &'a [Segment<Value>],
    /// `None` when none of these is chosen.
    pub selection: Option<Value>,
    /// The page's own material on a card, or a card's on a page.
    pub material: Material,
}

impl<Value: Copy + PartialEq + 'static> SegmentedChoice<'_, Value> {
    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        on_select: impl Fn(&mut S, Value, &mut Tx) + Clone + 'static,
    ) -> El {
        let segments = self.segments.iter().map(|&Segment { value, label }| {
            let on_select = on_select.clone();
            let segment = self.segment(theme, label, self.selection == Some(value));
            theme
                .pressable(segment, Availability::Ready, move |state, tx| {
                    on_select(state, value, tx);
                })
                .key(label)
                .role("radio")
                .label(label)
                .checked(self.selection == Some(value))
        });
        theme
            .surface(self.material, GROUP_RADIUS)
            .key(self.label.to_owned())
            .role("radiogroup")
            .label(self.label)
            .h(GROUP_HEIGHT)
            .padding(GROUP_PADDING)
            .child(row().w_full().h_full().children(segments))
    }

    fn segment(&self, theme: &Theme, label: &'static str, is_selected: bool) -> El {
        let ink = if is_selected {
            Ink::OnAccent
        } else {
            Ink::TextSecondary
        };
        // The same piece in every segment, so it slides instead of jumping.
        let highlight = is_selected.then(|| {
            theme
                .surface(Material::Primary, HIGHLIGHT_RADIUS)
                .absolute(0.0, 0.0)
                .w_full()
                .h_full()
                .matched(format!("chosen in {}", self.label))
                .matched_in_place()
                .matched_motion(theme.motion.or_fade(overshoot()))
        });
        el().grow(1.0)
            .h_full()
            .center()
            .radius(HIGHLIGHT_RADIUS)
            .children(highlight)
            .child(theme.whole_words(label, Lettering::SmallBold, ink))
    }
}
