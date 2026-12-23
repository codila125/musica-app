//! Buttons with words, and round ones with only an icon.

use rune::{El, LoopSpec, Tx, el, row};

use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::Availability;
use super::theme::{PRESS_SIZE, TIGHT_GAP, Theme};
use super::words::Lettering;

const SPINNER_TURN_SECONDS: f64 = 0.9;
const SPINNER_STEPS_PER_SECOND: f32 = 30.0;
const OUTLINE_WIDTH: f32 = 1.5;
const OUTLINE_STRENGTH: f32 = 0.4;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum ButtonLook {
    /// The one main thing to do.
    Primary,
    #[default]
    Quiet,
    /// Words alone, for the way out below a main button.
    Plain,
    Danger,
    /// Leads to something that removes, without removing yet.
    DangerQuiet,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum ButtonSize {
    Small,
    Medium,
    /// Shares a narrow row with others like it.
    Pill,
    #[default]
    Regular,
    Large,
}

impl ButtonLook {
    const fn material(self) -> Option<Material> {
        match self {
            Self::Primary => Some(Material::Primary),
            Self::Quiet => Some(Material::Raised),
            Self::Plain => None,
            Self::Danger => Some(Material::Danger),
            Self::DangerQuiet => Some(Material::Surface),
        }
    }

    const fn ink(self) -> Ink {
        match self {
            Self::Primary => Ink::OnAccent,
            Self::Quiet | Self::Plain => Ink::Text,
            Self::Danger => Ink::Background,
            Self::DangerQuiet => Ink::Danger,
        }
    }
}

impl ButtonSize {
    const fn height(self) -> f32 {
        match self {
            Self::Small => 36.0,
            Self::Medium => 40.0,
            Self::Pill | Self::Regular => 44.0,
            Self::Large => 52.0,
        }
    }

    const fn side_padding(self) -> f32 {
        match self {
            Self::Small => 14.0,
            Self::Pill => 7.0,
            Self::Medium | Self::Regular | Self::Large => 18.0,
        }
    }

    const fn glyph_size(self) -> f32 {
        match self {
            Self::Small => 18.0,
            Self::Medium | Self::Pill | Self::Regular => 20.0,
            Self::Large => 21.0,
        }
    }

    const fn lettering(self) -> Lettering {
        match self {
            Self::Small | Self::Pill => Lettering::SmallBold,
            Self::Medium | Self::Regular | Self::Large => Lettering::Name,
        }
    }
}

/// A button with words on it. Its key is its label unless the caller gives it another.
#[derive(Clone, Copy, Debug)]
pub struct Button<'a> {
    label: &'a str,
    look: ButtonLook,
    size: ButtonSize,
    glyph: Option<Glyph>,
    availability: Availability,
}

impl<'a> Button<'a> {
    pub fn new(label: &'a str) -> Self {
        Self {
            label,
            look: ButtonLook::default(),
            size: ButtonSize::default(),
            glyph: None,
            availability: Availability::default(),
        }
    }

    pub fn primary(label: &'a str) -> Self {
        Self::new(label).look(ButtonLook::Primary)
    }

    /// The button that plays a list's songs in a random order.
    pub fn shuffle() -> Self {
        Self::primary("Shuffle")
            .glyph(Glyph::Shuffle)
            .size(ButtonSize::Medium)
    }

    pub const fn look(self, look: ButtonLook) -> Self {
        Self { look, ..self }
    }

    pub const fn size(self, size: ButtonSize) -> Self {
        Self { size, ..self }
    }

    pub const fn glyph(self, glyph: Glyph) -> Self {
        Self {
            glyph: Some(glyph),
            ..self
        }
    }

    pub const fn availability(self, availability: Availability) -> Self {
        Self {
            availability,
            ..self
        }
    }

    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        theme
            .pressable(self.sign(theme), self.availability, handler)
            .key(self.label.to_owned())
            .label(self.label)
    }

    /// Looks like the button but only says how things are.
    pub fn sign(self, theme: &Theme) -> El {
        let ink = self.look.ink();
        let height = self.size.height();
        let glyph_size = self.size.glyph_size();
        let mark = match (self.availability, self.glyph) {
            (Availability::Busy, _) => Some(theme.spinner(glyph_size, ink)),
            (_, Some(glyph)) => Some(theme.glyph(glyph, glyph_size, ink)),
            (_, None) => None,
        };
        let pill = self
            .look
            .material()
            .map_or_else(el, |material| theme.surface(material, height / 2.0))
            .radius(height / 2.0)
            .h(height);
        // Over the material, which would hide a border of the pill itself.
        let outline = (self.look == ButtonLook::DangerQuiet).then(|| {
            let color = theme.color(Ink::Danger).alpha(OUTLINE_STRENGTH);
            el().absolute(0.0, 0.0)
                .w_full()
                .h_full()
                .radius(height / 2.0)
                .border(OUTLINE_WIDTH, color)
        });
        // Fills a button stretched wider than its words, which then sit in its middle.
        let content = row()
            .w_full()
            .h_full()
            .px(self.size.side_padding())
            .center()
            .gap(TIGHT_GAP)
            .children(mark)
            .child(theme.whole_words(self.label, self.size.lettering(), ink));
        pill.children(outline).child(content)
    }
}

/// A round button with only an icon; its name shows when the pointer rests on it.
#[derive(Clone, Copy, Debug)]
pub struct IconButton<'a> {
    glyph: Glyph,
    label: &'a str,
    glyph_size: f32,
    size: f32,
    ink: Ink,
    material: Option<Material>,
    availability: Availability,
}

impl<'a> IconButton<'a> {
    pub const fn new(glyph: Glyph, label: &'a str) -> Self {
        Self {
            glyph,
            label,
            glyph_size: 24.0,
            size: PRESS_SIZE,
            ink: Ink::Text,
            material: None,
            availability: Availability::Ready,
        }
    }

    pub const fn glyph_size(self, glyph_size: f32) -> Self {
        Self { glyph_size, ..self }
    }

    /// Width and height of the round area that takes presses.
    pub const fn size(self, size: f32) -> Self {
        Self { size, ..self }
    }

    pub const fn ink(self, ink: Ink) -> Self {
        Self { ink, ..self }
    }

    /// Fills the circle behind the icon; without it the icon stands alone.
    pub const fn material(self, material: Material) -> Self {
        Self {
            material: Some(material),
            ..self
        }
    }

    pub const fn availability(self, availability: Availability) -> Self {
        Self {
            availability,
            ..self
        }
    }

    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let icon = if self.availability == Availability::Busy {
            theme.spinner(self.glyph_size, self.ink)
        } else {
            theme.glyph(self.glyph, self.glyph_size, self.ink)
        };
        let circle = self
            .material
            .map_or_else(el, |material| theme.disc(material, self.size))
            .size(self.size, self.size)
            .radius(self.size / 2.0)
            .center()
            .child(icon);
        theme
            .pressable(circle, self.availability, handler)
            .key(self.label.to_owned())
            .label(self.label)
            .help(self.label)
    }
}

impl Theme {
    /// Turns for as long as something is being worked on.
    pub fn spinner(&self, size: f32, ink: Ink) -> El {
        let turning = LoopSpec::rotation(SPINNER_TURN_SECONDS).fps(SPINNER_STEPS_PER_SECOND);
        self.glyph(Glyph::Spinner, size, ink)
            .key("spinner")
            .role("progressbar")
            // Standing still would read as stuck, so it turns even when little else moves.
            .looping(turning.essential(true))
    }
}

#[cfg(test)]
mod tests {
    use rune::{Cx, Env, Key, KeyEvent, Mods, Runtime, col};

    use super::*;
    use crate::ui::theme::Appearance;

    #[derive(Debug, Default)]
    struct Presses {
        appearance: Appearance,
        availability: Availability,
        count: u32,
    }

    fn view(presses: &Presses, cx: &mut Cx<Presses>) -> El {
        let theme = presses.appearance.theme(cx);
        let button = Button::primary("Play").availability(presses.availability);
        col().child(button.show(&theme, |presses: &mut Presses, _| presses.count += 1))
    }

    fn a_button(availability: Availability) -> Runtime<Presses> {
        let presses = Presses {
            availability,
            ..Presses::default()
        };
        let mut window = Runtime::new(presses, view, (320.0, 200.0), Env::new(false, 1.0));
        window.frame(0.0);
        window
    }

    #[test]
    fn is_as_wide_as_its_words_at_the_start_of_a_page() {
        // Given a button that its parent does not stretch
        fn page(presses: &Presses, cx: &mut Cx<Presses>) -> El {
            col().items_start().child(view(presses, cx).items_start())
        }
        let mut window = Runtime::new(
            Presses::default(),
            page,
            (320.0, 200.0),
            Env::new(false, 1.0),
        );

        // When it is shown
        window.frame(0.0);

        // Then its words fit between its sides
        let [_, _, width, height] = window.find_by_role("button", "Play").unwrap().rect;
        assert!(width > height * 1.5, "{width} wide");
    }

    #[test]
    fn does_its_work_when_pressed() {
        // Given a button that is ready
        let mut window = a_button(Availability::Ready);

        // When it is pressed
        window.click("Play");

        // Then its work is done once
        assert_eq!(window.state.count, 1);
    }

    #[test]
    fn does_its_work_for_the_return_key() {
        // Given a button the keyboard has reached
        let mut window = a_button(Availability::Ready);
        window.focus_by_role("button", "Play");
        window.frame(0.0);

        // When Return is pressed
        window.key(KeyEvent {
            key: Key::Enter,
            mods: Mods::NONE,
        });
        window.frame(0.0);

        // Then its work is done once
        assert_eq!(window.state.count, 1);
    }

    #[test]
    fn takes_no_more_presses_while_it_works() {
        // Given buttons that are busy and disabled
        let windows = [Availability::Busy, Availability::Disabled].map(a_button);

        // When the middle of each is pressed
        let counts = windows.map(|mut window| {
            window.pointer_down(20.0, 20.0);
            window.pointer_up(20.0, 20.0);
            window.frame(0.0);
            window.state.count
        });

        // Then nothing happens
        assert_eq!(counts, [0, 0]);
    }
}
