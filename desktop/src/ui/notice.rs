//! Small problems, and work that is done, told without stopping the listener.

use std::rc::Rc;
use std::time::Duration;

use rune::{El, LiveRegion, Transition, Tx, col, el};

use super::button::Button;
use super::motion::{Motion, Rise, arrive};
use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::theme::{NOTICE_RADIUS, Theme};
use super::words::Lettering;

const SHOWN_SECONDS: f64 = 5.0;
/// Long enough to read the problem and reach the button.
const SHOWN_WITH_ACTION_SECONDS: f64 = 9.0;

pub const NOTICE_WIDTH: f32 = 520.0;
const NOTICE_HEIGHT: f32 = 76.0;
const NOTICE_RISE: f32 = 24.0;
const NOTICE_GAP: f32 = 12.0;
const WORDS_START: f32 = 112.0;
const SINKING: Duration = Duration::from_millis(900);
const SUN_TRAVEL: f32 = 34.0;
const RECORD_SIZE: f32 = 164.0;
const RECORD_LEFT: f32 = -84.0;
const SUN_SIZE: f32 = 36.0;
const SUN_LEFT: f32 = 64.0;
const LABEL_SIZE: f32 = 46.0;
const LABEL_LEFT: f32 = 14.0;
/// The record lies a little below the middle of the card.
const RECORD_DROP: f32 = 12.0;

type Action<S> = Rc<dyn Fn(&mut S, &mut Tx)>;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Tone {
    Problem,
    Done,
}

impl Tone {
    const fn ink(self) -> Ink {
        match self {
            Self::Problem => Ink::Danger,
            Self::Done => Ink::Selected,
        }
    }

    const fn role(self) -> &'static str {
        match self {
            Self::Problem => "alert",
            Self::Done => "status",
        }
    }
}

/// A small problem or something done, and perhaps one thing to do about it.
pub struct Notice<S> {
    tone: Tone,
    pub glyph: Glyph,
    pub title: String,
    pub message: Option<String>,
    action: Option<(&'static str, Action<S>)>,
}

impl<S> std::fmt::Debug for Notice<S> {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Notice")
            .field("title", &self.title)
            .finish_non_exhaustive()
    }
}

impl<S: 'static> Notice<S> {
    pub fn new(glyph: Glyph, title: impl Into<String>) -> Self {
        Self {
            tone: Tone::Problem,
            glyph,
            title: title.into(),
            message: None,
            action: None,
        }
    }

    /// Says that something the listener asked for is done.
    pub fn done(title: impl Into<String>) -> Self {
        Self {
            tone: Tone::Done,
            ..Self::new(Glyph::Check, title)
        }
    }

    pub fn message(self, message: impl Into<String>) -> Self {
        Self {
            message: Some(message.into()),
            ..self
        }
    }

    /// The button at the end of the notice. Pressing it also closes the notice.
    pub fn action(self, label: &'static str, handler: impl Fn(&mut S, &mut Tx) + 'static) -> Self {
        Self {
            action: Some((label, Rc::new(handler))),
            ..self
        }
    }

    /// The card for a problem that stays until it is over.
    pub fn show_card(&self, theme: &Theme) -> El {
        let button = self.action.as_ref().map(|(label, action)| {
            let action = Rc::clone(action);
            Button::primary(label).show(theme, move |state: &mut S, tx| action(state, tx))
        });
        rising_card(theme, self, button)
    }

    const fn seconds_shown(&self) -> f64 {
        if self.action.is_some() {
            SHOWN_WITH_ACTION_SECONDS
        } else {
            SHOWN_SECONDS
        }
    }
}

/// The notice on screen. A new one takes the place of the one before.
#[derive(Debug)]
pub struct Notices<S> {
    current: Option<Current<S>>,
    shown_so_far: u64,
}

#[derive(Debug)]
struct Current<S> {
    notice: Notice<S>,
    leaves_at: f64,
}

impl<S> Default for Notices<S> {
    fn default() -> Self {
        Self {
            current: None,
            shown_so_far: 0,
        }
    }
}

impl<S: 'static> Notices<S> {
    pub fn show(&mut self, notice: Notice<S>, tx: &mut Tx) {
        let leaves_at = self.show_at(notice, tx.clock());
        tx.wake_at(leaves_at);
    }

    fn show_at(&mut self, notice: Notice<S>, now: f64) -> f64 {
        let leaves_at = now + notice.seconds_shown();
        self.shown_so_far += 1;
        self.current = Some(Current { notice, leaves_at });
        leaves_at
    }

    /// Shows a notice that stays, for pictures of it.
    #[cfg(debug_assertions)]
    pub fn show_without_leaving(&mut self, notice: Notice<S>) {
        self.show_at(notice, f64::INFINITY);
    }

    /// Takes the notice away once its time is over. Returns whether it did.
    pub fn leave_when_due(&mut self, now: f64) -> bool {
        self.current
            .take_if(|current| current.leaves_at <= now)
            .is_some()
    }

    pub const fn current(&self) -> Option<&Notice<S>> {
        match &self.current {
            Some(current) => Some(&current.notice),
            None => None,
        }
    }

    /// The card for the current notice. `of` finds these notices in the app's state.
    pub fn show_card(&self, theme: &Theme, of: fn(&mut S) -> &mut Self) -> Option<El> {
        let notice = self.current()?;
        let button = notice.action.as_ref().map(|(label, action)| {
            let action = Rc::clone(action);
            Button::primary(label).show(theme, move |state: &mut S, tx| {
                of(state).current = None;
                action(state, tx);
            })
        });
        let card = rising_card(theme, notice, button);
        Some(card.key(format!("notice {}", self.shown_so_far)))
    }
}

fn rising_card<S>(theme: &Theme, notice: &Notice<S>, button: Option<El>) -> El {
    let rise = Rise {
        distance: NOTICE_RISE,
        ..Rise::default()
    };
    theme.motion.rise(notice_card(theme, notice, button), rise)
}

/// The sun sinks behind a record that carries the reason on its label.
fn notice_card<S>(theme: &Theme, notice: &Notice<S>, button: Option<El>) -> El {
    let sinking = match theme.motion {
        Motion::Full => Transition::offset(SUN_TRAVEL, 0.0),
        Motion::Reduced => Transition::none(),
    };
    let sun = beside_middle(theme.disc(Material::SunSmall, SUN_SIZE), SUN_LEFT, SUN_SIZE)
        .transition(sinking)
        .transition_motion(arrive(SINKING), arrive(SINKING));
    let record = beside_middle(
        theme.disc(Material::Disc, RECORD_SIZE),
        RECORD_LEFT,
        RECORD_SIZE,
    );
    let label = beside_middle(
        theme
            .disc(Material::Cloth, LABEL_SIZE)
            .center()
            .child(theme.glyph(notice.glyph, 25.0, notice.tone.ink())),
        LABEL_LEFT,
        LABEL_SIZE,
    );
    let message = notice
        .message
        .as_ref()
        .map(|message| theme.paragraph(message, Lettering::Small, Ink::TextSecondary));
    let picture = el()
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .radius(NOTICE_RADIUS)
        .clip_rounded(NOTICE_RADIUS)
        .inert()
        .children([sun, record, label]);
    theme
        .surface(Material::Surface, NOTICE_RADIUS)
        .role(notice.tone.role())
        .live_region(LiveRegion::Polite)
        .w_full()
        .min_h(NOTICE_HEIGHT)
        .shadow(8.0, 28.0, theme.color(Ink::Shadow))
        .items_center()
        .gap(NOTICE_GAP)
        .py(NOTICE_GAP)
        .pr(NOTICE_GAP)
        .pl(WORDS_START)
        .child(picture)
        .child(
            col()
                .grow(1.0)
                .shrink()
                .gap(2.0)
                .child(theme.paragraph(&notice.title, Lettering::Name, Ink::Text))
                .children(message),
        )
        .children(button)
}

/// Places a circle by its left edge, a little below the middle of its parent.
fn beside_middle(circle: El, left: f32, size: f32) -> El {
    circle
        .absolute(left, 0.0)
        .top_frac(0.5)
        .mt(RECORD_DROP - size / 2.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    type NoState = ();

    fn problem() -> Notice<NoState> {
        Notice::new(Glyph::WifiOff, "No connection")
    }

    #[test]
    fn leaves_when_its_time_is_over() {
        // Given a notice shown a hundred seconds in
        let mut notices = Notices::default();
        notices.show_at(problem(), 100.0);

        // When the clock passes just before and just after its five seconds
        let has_left = [notices.leave_when_due(104.9), notices.leave_when_due(105.0)];

        // Then it leaves only when they are over
        assert_eq!(has_left, [false, true]);
        assert!(notices.current().is_none());
    }

    #[test]
    fn stays_longer_when_there_is_something_to_press() {
        // Given a notice with a button
        let mut notices = Notices::default();
        notices.show_at(problem().action("Retry", |(), _| {}), 0.0);

        // When the time of a plain notice is over
        let has_left = notices.leave_when_due(5.0);

        // Then it is still there
        assert!(!has_left);
    }

    #[test]
    fn makes_room_for_the_next_one() {
        // Given a notice on screen
        let mut notices = Notices::default();
        notices.show_at(problem(), 0.0);

        // When another problem is told a little later
        notices.show_at(Notice::new(Glyph::Error, "Playback failed"), 4.0);

        // Then it takes the first one's place, with time of its own
        assert!(!notices.leave_when_due(5.0));
        assert_eq!(
            notices.current().map(|notice| notice.title.as_str()),
            Some("Playback failed")
        );
    }
}
