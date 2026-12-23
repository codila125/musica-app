//! What opens over the page: menus beside the thing they belong to, and dialogs in the middle.

use std::time::Duration;

use rune::{Align, El, ScrollSpec, Side, Transition, Tx, col, el, row};

use super::motion::{Motion, Rise, arrive, travel};
use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::Availability;
use super::theme::{OVERLAY_RADIUS, PAGE_MARGIN, Theme};
use super::words::Lettering;

pub const MENU_WIDTH: f32 = 320.0;
pub const DIALOG_WIDTH: f32 = 440.0;
const EDGE_GAP: f32 = 16.0;
const ANCHOR_GAP: f32 = 6.0;

const OPEN: Duration = Duration::from_millis(520);
const CLOSE: Duration = Duration::from_millis(300);
const CARD_RISE: f32 = 16.0;

const FIRST_ITEM: Duration = Duration::from_millis(80);
const ITEM_STAGGER: Duration = Duration::from_millis(50);
const ITEM_HEIGHT: f32 = 46.0;
const ITEM_GAP: f32 = 16.0;

/// Where an overlay opens.
#[derive(Clone, Debug, PartialEq)]
pub enum Place {
    /// Below the element with this key, ending where it ends, moved to stay in the window.
    Beside(String),
    /// Below the element with this key, starting where it starts.
    Under(String),
    /// Where the pointer pressed, for right-clicks.
    AtPointer { x: f32, y: f32 },
    /// In the middle, with the page dimmed behind it, for questions and forms.
    Centred,
}

/// Something open over the page. Put it last in the window, so it lies on top.
#[derive(Clone, Debug)]
pub struct Overlay<'a> {
    /// Said by screen readers when it opens, and its key.
    pub label: &'a str,
    pub place: Place,
}

impl Overlay<'_> {
    /// Escape and presses beside it call `on_close`.
    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        content: El,
        on_close: impl Fn(&mut S) + 'static,
    ) -> El {
        let is_centred = self.place == Place::Centred;
        let card = self.card(theme, content).modal(true, on_close);
        let area = el()
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .transition(Transition::opacity())
            .transition_motion(
                theme.motion.or_fade(arrive(OPEN)),
                theme.motion.or_fade(travel(CLOSE)),
            );
        if is_centred {
            area.center()
                .padding(EDGE_GAP)
                .fill(theme.color(Ink::Backdrop))
                .child(card)
        } else {
            area.child(card)
        }
    }

    fn card(self, theme: &Theme, content: El) -> El {
        let Self { label, place } = self;
        let body = col()
            .w_full()
            .shrink()
            .min_h(0.0)
            .scroll(ScrollSpec::default())
            .child(col().w_full().px(PAGE_MARGIN).child(content));
        let card = theme
            .lined(col(), Material::Surface, OVERLAY_RADIUS)
            .key(label.to_owned())
            .role("dialog")
            .label(label)
            .py(PAGE_MARGIN)
            .shadow(CARD_RISE, CARD_RISE * 3.0, theme.color(Ink::Shadow))
            .child(body);
        let card = match place {
            Place::Centred => card.w(DIALOG_WIDTH).shrink().min_h(0.0),
            Place::Beside(key) => card
                .w(MENU_WIDTH)
                .anchored_fit(key, Side::Bottom, Align::End, ANCHOR_GAP)
                .anchored_margin(EDGE_GAP),
            Place::Under(key) => card
                .w(MENU_WIDTH)
                .anchored_fit(key, Side::Bottom, Align::Start, ANCHOR_GAP)
                .anchored_margin(EDGE_GAP),
            Place::AtPointer { x, y } => card
                .w(MENU_WIDTH)
                .anchored_rect([x, y, 0.0, 0.0], Side::Bottom, Align::Start, 0.0)
                .anchored_margin(EDGE_GAP),
        };
        let transition = match theme.motion {
            Motion::Full => Transition::opacity().combined(Transition::offset(0.0, CARD_RISE)),
            Motion::Reduced => Transition::opacity(),
        };
        card.transition(transition).transition_motion(
            theme.motion.or_fade(arrive(OPEN)),
            theme.motion.or_fade(travel(CLOSE)),
        )
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum MenuItemLook {
    #[default]
    Plain,
    /// The one in use, with a check mark.
    Selected,
    /// Removes something.
    Destructive,
}

/// One thing to do in a menu.
#[derive(Clone, Copy, Debug)]
pub struct MenuItem<'a> {
    pub glyph: Glyph,
    pub label: &'a str,
    pub look: MenuItemLook,
    pub availability: Availability,
    /// Its place in the menu; each one arrives just after the one above.
    pub order: u32,
}

impl<'a> MenuItem<'a> {
    pub const fn new(glyph: Glyph, label: &'a str, order: u32) -> Self {
        Self {
            glyph,
            label,
            look: MenuItemLook::Plain,
            availability: Availability::Ready,
            order,
        }
    }

    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        handler: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let (ink, icon_ink) = match self.look {
            MenuItemLook::Plain => (Ink::Text, Ink::TextSecondary),
            MenuItemLook::Selected => (Ink::Selected, Ink::Selected),
            MenuItemLook::Destructive => (Ink::Danger, Ink::Danger),
        };
        let icon = if self.availability == Availability::Busy {
            theme.spinner(24.0, Ink::Selected)
        } else {
            theme.glyph(self.glyph, 24.0, icon_ink)
        };
        let is_selected = self.look == MenuItemLook::Selected;
        let line = row()
            .w_full()
            .h(ITEM_HEIGHT)
            .items_center()
            .gap(ITEM_GAP)
            .child(icon)
            .child(theme.words(self.label, Lettering::Name, ink).grow(1.0))
            .children(is_selected.then(|| theme.glyph(Glyph::Check, 24.0, Ink::Selected)));
        let item = theme
            .pressable(line, self.availability, handler)
            .key(self.label.to_owned())
            .role("menuitem")
            .label(self.label);
        theme.motion.rise(
            el().w_full()
                .key(format!("place of {}", self.label))
                .child(item),
            Rise::after(FIRST_ITEM + ITEM_STAGGER * self.order),
        )
    }
}

impl Theme {
    /// The large words at the top of a dialog or menu.
    pub fn overlay_title(&self, title: &str) -> El {
        self.paragraph(title, Lettering::SheetTitle, Ink::Text)
            .role("heading")
    }
}

#[cfg(test)]
mod tests {
    use rune::{Cx, Env, PointerPress, Runtime};

    use super::*;
    use crate::ui::theme::Appearance;

    const WINDOW: (f32, f32) = (720.0, 560.0);

    #[derive(Debug, Default)]
    struct Song {
        appearance: Appearance,
        menu: Option<(f32, f32)>,
        is_removed: bool,
    }

    fn view(song: &Song, cx: &mut Cx<Song>) -> El {
        let theme = song.appearance.theme(cx);
        let menu = song.menu.map(|(x, y)| {
            let remove = MenuItem::new(Glyph::Delete, "Remove", 0);
            let content = remove.show(&theme, |song: &mut Song, _| song.is_removed = true);
            let overlay = Overlay {
                label: "Song",
                place: Place::AtPointer { x, y },
            };
            overlay.show(&theme, content, |song: &mut Song| song.menu = None)
        });
        el().w_full()
            .h_full()
            .on_secondary_press(|song: &mut Song, press: PointerPress, _| {
                song.menu = Some((press.x, press.y));
            })
            .children(menu)
    }

    fn a_song_right_clicked_at(x: f32, y: f32) -> Runtime<Song> {
        let mut window = Runtime::new(Song::default(), view, WINDOW, Env::new(false, 1.0));
        window.frame(0.0);
        window.secondary_down(x, y);
        window.secondary_up(x, y);
        for _ in 0..90 {
            window.frame(1.0 / 60.0);
        }
        window
    }

    #[test]
    fn opens_a_menu_where_the_pointer_right_clicked() {
        // Given a song in the middle of a window
        let (x, y) = (200.0, 100.0);

        // When it is right-clicked
        let window = a_song_right_clicked_at(x, y);

        // Then its menu starts right there
        let [left, top, ..] = window.find_by_role("dialog", "Song").unwrap().rect;
        assert!((left - x).abs() < 1.0);
        assert!((top - y).abs() < 1.0);
    }

    #[test]
    fn keeps_a_menu_inside_the_window() {
        // Given a song in the far corner of a window
        let (x, y) = (WINDOW.0 - 4.0, WINDOW.1 - 4.0);

        // When it is right-clicked
        let window = a_song_right_clicked_at(x, y);

        // Then its whole menu can be seen
        let [left, top, width, height] = window.find_by_role("dialog", "Song").unwrap().rect;
        assert!(left >= 0.0 && left + width <= WINDOW.0);
        assert!(top >= 0.0 && top + height <= WINDOW.1);
    }

    #[test]
    fn does_what_is_pressed_in_the_menu() {
        // Given an open menu
        let mut window = a_song_right_clicked_at(200.0, 100.0);

        // When its item is pressed
        window.click_by_role("menuitem", "Remove");
        window.frame(0.0);

        // Then it is done
        assert!(window.state.is_removed);
    }
}
