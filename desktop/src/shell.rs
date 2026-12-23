//! The frame around every page: the record with the tabs, the player's place and the notices.

pub mod layout;
mod nav_icon;
pub mod navigation;
mod rail;
pub mod route;
pub mod shortcuts;
pub mod tabs;

use std::time::Duration;

use rune::{Anim, AnimExt, Curve, Easing, El, Transition, Tx, el};

use layout::{Dock, MINI_PLAYER_GAP, MINI_PLAYER_HEIGHT, PLAYER_PANEL_GAP, TITLE_STRIP};
use navigation::Navigation;
use tabs::Tab;

use crate::ui::motion::{Motion, REDUCED_FADE};
use crate::ui::notice::NOTICE_WIDTH;
use crate::ui::palette::Ink;
use crate::ui::theme::{PAGE_MARGIN, Theme};

const PAGE_FADE: Duration = Duration::from_millis(160);
const PAGE_LEAVE: Duration = Duration::from_millis(70);
const PAGE_LIFT: f32 = 14.0;
/// How far above the mini player lists begin to fade.
const FADE_REACH: f32 = 40.0;
const NOTICE_GAP: f32 = 14.0;

/// The window's size and how it is shared out.
#[derive(Clone, Copy, Debug)]
pub struct Frame {
    pub window: (f32, f32),
    pub dock: Dock,
}

/// What the shell holds this frame.
pub struct Contents {
    /// Fills the space between the record and the player.
    pub page: El,
    /// The panel at the right, or the bar at the bottom. Fills the place it is given.
    pub player: Option<El>,
    /// Covers the page and the record while it is open.
    pub full_player: Option<El>,
    pub notice: Option<El>,
    /// Menus and dialogs, over everything else.
    pub overlay: Option<El>,
}

impl Theme {
    /// The whole window.
    pub fn shell<S: 'static, Route>(
        &self,
        (frame, contents): (Frame, Contents),
        navigation: &Navigation<Route>,
        on_select: impl Fn(&mut S, Tab, &mut Tx) + Clone + 'static,
    ) -> El {
        let Frame { window, dock } = frame;
        let page = self
            .turning(contents.page)
            .key(format!("page {}", navigation.turns()));
        let page_area = el()
            .pin(Some(dock.left), Some(dock.top), Some(dock.right), Some(0.0))
            .child(page);
        let has_mini_player = contents.player.is_some() && dock.bottom > 0.0;
        let player = contents.player.map(|player| place_player(player, dock));
        let notice = contents.notice.map(|notice| place_notice(notice, dock));
        self.page_cloth()
            .w_full()
            .h_full()
            .child(page_area)
            .children(has_mini_player.then(|| self.fade_below(dock)))
            .child(rail::rail(self, (navigation, window.1), on_select))
            .children(player)
            .children(contents.full_player)
            .child(title_strip())
            .children(notice)
            .children(contents.overlay)
    }

    /// The page fades in while rising into place, once the one before has sunk away.
    fn turning(&self, page: El) -> El {
        let (transition, duration) = match self.motion {
            Motion::Full => (
                Transition::opacity().combined(Transition::offset(0.0, PAGE_LIFT)),
                PAGE_FADE,
            ),
            Motion::Reduced => (Transition::opacity(), REDUCED_FADE),
        };
        let fade = |duration: Duration| Curve::tween(duration.as_secs_f32(), Easing::EASE_IN_OUT);
        // The old page is gone before the new one shows, so their words never mix.
        let enter = Anim::from(fade(duration)).delay(PAGE_LEAVE.as_secs_f32());
        el().absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .transition(transition)
            .transition_motion(enter, fade(PAGE_LEAVE))
            .child(page)
    }

    /// Lets a list run out behind the mini player instead of ending at an edge.
    fn fade_below(&self, dock: Dock) -> El {
        let background = self.color(Ink::Background);
        el().pin(Some(dock.left), None, Some(0.0), Some(0.0))
            .h(dock.bottom + FADE_REACH)
            .inert()
            .linear_gradient(
                std::f32::consts::PI,
                [(0.0, background.alpha(0.0)), (0.6, background)],
            )
    }
}

fn place_player(player: El, dock: Dock) -> El {
    if dock.bottom > 0.0 {
        return el()
            .pin(
                Some(dock.left),
                None,
                Some(PAGE_MARGIN),
                Some(MINI_PLAYER_GAP),
            )
            .h(MINI_PLAYER_HEIGHT)
            .child(player);
    }
    el().pin(
        None,
        Some(PLAYER_PANEL_GAP),
        Some(PLAYER_PANEL_GAP),
        Some(PLAYER_PANEL_GAP),
    )
    .w(dock.right - PLAYER_PANEL_GAP)
    .child(player)
}

/// Just above the player, in the middle of the page.
fn place_notice(notice: El, dock: Dock) -> El {
    el().pin(
        Some(dock.left + NOTICE_GAP),
        None,
        Some(dock.right + NOTICE_GAP),
        Some(dock.bottom + NOTICE_GAP),
    )
    .justify_center()
    .child(el().w_full().max_w(NOTICE_WIDTH).child(notice))
}

/// Moves the window. Lies under nothing that can be pressed, as pages begin below it.
fn title_strip() -> El {
    el().key("title strip")
        .absolute(0.0, 0.0)
        .w_full()
        .h(TITLE_STRIP)
        .window_drag()
}
