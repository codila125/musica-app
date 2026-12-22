//! What plays next, in an order the listener can change.

use std::borrow::Cow;
use std::sync::Arc;
use std::time::Duration;

use rune::{Cursor, DragAutoScroll, El, GrowthSpec, Key, Phase, ScrollSpec, Tx, col, el, row};

use super::queue_song::{self, RowLook};
use super::reorder::QUEUE_ROW_HEIGHT;
use super::{Look, Panel, Stage};
use crate::music::Track;
use crate::state::State;
use crate::ui::button::IconButton;
use crate::ui::motion::arrive;
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::{CARD_RADIUS, PRESS_SIZE};
use crate::ui::words::Lettering;

pub const QUEUE_KEY: &str = "queue";
const COVER_SIZE: f32 = 46.0;
const HEADING_HEIGHT: f32 = 44.0;
const HEADING_PADDING: f32 = 14.0;
const LIFTED_INSET: f32 = 8.0;
const LIFTED_TILT: f32 = -1.2 * std::f32::consts::PI / 180.0;
const STEP_ASIDE: Duration = Duration::from_millis(180);
/// The list moves by itself while a song is held this close to its edges.
const SCROLL_EDGE: f32 = 56.0;
const SCROLL_SPEED: f32 = 420.0;

pub fn show(state: &State, look: Look<'_>) -> El {
    let theme = look.theme;
    let count = state.playback.player().upcoming().len();
    if count == 0 {
        return theme.list_message(
            "Nothing up next",
            "Choose Play next in any song’s menu to add it here.",
        );
    }
    let heading = row()
        .w_full()
        .h(HEADING_HEIGHT)
        .px(HEADING_PADDING)
        .items_center()
        .justify_between()
        .child(
            theme
                .words("Next up", Lettering::Section, Ink::Text)
                .role("heading"),
        )
        .child(theme.words("Drag to reorder", Lettering::Small, Ink::TextSecondary));
    let rows = RowLook::from(look);
    let list = col()
        .key(QUEUE_KEY)
        .w_full()
        .grow(1.0)
        .shrink()
        .min_h(0.0)
        .scroll(ScrollSpec::default())
        .scroll_drag_auto_scroll(
            DragAutoScroll::new(SCROLL_EDGE, SCROLL_SPEED).on_pointer_drag(true),
        )
        .on_scroll_offset_state(State::hear_queue_scroll)
        .child(col().w_full().growth(GrowthSpec::default()).virtual_rows(
            count,
            QUEUE_ROW_HEIGHT,
            key_of,
            move |state, index| queue_row(state, &rows, index),
        ));
    col().w_full().h_full().child(heading).child(list)
}

pub fn key_of(state: &State, index: usize) -> Cow<'_, str> {
    let track = state.playback.player().upcoming().get(index);
    Cow::Borrowed(track.map_or("", |track| track.id.as_str()))
}

fn queue_row(state: &State, look: &RowLook, index: usize) -> El {
    let Some(track) = state.playback.player().upcoming().get(index) else {
        return el();
    };
    let theme = &look.theme;
    let lift = state.now_playing.queue_drag.lift();
    let is_lifted = lift.is_some_and(|lift| lift.from == index);
    let song = song_button(state, look, track);
    let remove_label = format!("Remove {} from Up Next", track.title);
    let removed = Arc::clone(track);
    let remove = IconButton::new(Glyph::Close, &remove_label)
        .glyph_size(21.0)
        .ink(Ink::TextSecondary)
        .show(theme, move |state: &mut State, _| {
            state.play(|player, _| player.remove_upcoming(&removed.id));
        });
    let content = row()
        .w_full()
        .h(QUEUE_ROW_HEIGHT)
        .items_center()
        .px(4.0)
        .children(is_lifted.then(|| lifted_card(look)))
        .child(handle(look, (track, index), is_lifted))
        .child(song)
        .child(remove);
    if is_lifted {
        return content
            .raise()
            .rotate(LIFTED_TILT)
            .live_offset(&state.now_playing.queue_drag.shift);
    }
    let shift = lift.map_or(0.0, |lift| lift.shift_of(index));
    content
        .offset(0.0, shift)
        .offset_motion(theme.motion.or_fade(arrive(STEP_ASIDE)))
}

fn lifted_card(look: &RowLook) -> El {
    look.theme
        .surface(Material::Raised, CARD_RADIUS)
        .pin(Some(LIFTED_INSET), Some(0.0), Some(LIFTED_INSET), Some(0.0))
        .shadow(12.0, 30.0, look.theme.color(Ink::Shadow))
}

fn song_button(state: &State, look: &RowLook, track: &Arc<Track>) -> El {
    let label = format!("Play {}", track.title);
    let chosen = Arc::clone(track);
    look.theme
        .pressable(
            el().grow(1.0)
                .shrink()
                .h_full()
                .radius(CARD_RADIUS)
                .child(queue_song::show(state, look, (track, COVER_SIZE))),
            Availability::Ready,
            move |state: &mut State, _| state.play_from_queue(&chosen),
        )
        .key(label.clone())
        .label(label)
}

/// Takes the pointer to drag the song, and the arrow keys to move it row by row.
fn handle(look: &RowLook, (track, index): (&Track, usize), is_lifted: bool) -> El {
    let theme = &look.theme;
    let ink = if is_lifted {
        Ink::Selected
    } else {
        Ink::TextSecondary
    };
    let label = format!("Reorder {}", track.title);
    theme
        .focusable(el())
        .key(label.clone())
        .role("button")
        .label(label)
        .help("Drag, or press the up and down arrows")
        .size(PRESS_SIZE, PRESS_SIZE)
        .radius(PRESS_SIZE / 2.0)
        .center()
        .cursor(if is_lifted {
            Cursor::Grabbing
        } else {
            Cursor::Grab
        })
        .child(theme.glyph(Glyph::DragIndicator, 22.0, ink))
        .on_drag(move |state: &mut State, drag, tx| {
            if drag.phase == Phase::Up && drag.cancelled() {
                state.cancel_song_drag();
            } else {
                state.drag_song(index, (drag.phase, drag.dy), tx);
            }
        })
        .on_key(move |state: &mut State, event, _: &mut Tx| {
            let rows = match event.key {
                Key::Up if !event.mods.cmd => -1,
                Key::Down if !event.mods.cmd => 1,
                _ => return false,
            };
            state.move_song(index, rows);
            true
        })
}

impl State {
    /// Plays a song from the queue, which stays in the order it has.
    pub(super) fn play_from_queue(&mut self, track: &Track) {
        let Some(origin) = self.playback.player().origin().cloned() else {
            return;
        };
        self.play(|player, now| player.toggle_track(track, &origin, now));
        if self.now_playing.stage == Stage::Full(Some(Panel::Queue)) {
            self.now_playing.stage = Stage::Full(None);
        }
    }
}
