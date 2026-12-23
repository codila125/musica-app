//! The large player over the page: the cover above, the record and its buttons below.

use std::sync::Arc;
use std::time::Duration;

use rune::{El, Transition, col, el, row};

use super::controls::{self, ControlSizes};
use super::layout::{
    CONTROLS_DROP, CONTROLS_WIDTH, Frame, FullLayout, HEADER_HEIGHT, PILLS_BOTTOM, PanelPlace,
    RIM_HEIGHT,
};
use super::lyrics::LYRICS_KEY;
use super::pills::{self, PillRoom};
use super::{
    COVER_FLIGHT, Look, Panel, failure, lyrics_panel, queue_panel, seek_view, song_title, volume,
};
use crate::music::Track;
use crate::player::QueueOrigin;
use crate::state::State;
use crate::ui::button::IconButton;
use crate::ui::motion::{Motion, Rise, arrive, overshoot, travel};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::record::{Horizon, HorizonDepth};
use crate::ui::theme::PRESS_SIZE;
use crate::ui::words::Lettering;

const OPEN: Duration = Duration::from_millis(640);
const CLOSE: Duration = Duration::from_millis(560);
/// The parts wait until the record is nearly there, and then follow each other.
const FIRST_PART: Duration = Duration::from_millis(280);
const PART_STAGGER: Duration = Duration::from_millis(70);
const PART_RISE: f32 = 18.0;
const COVER_SETTLE: Duration = Duration::from_millis(300);
/// The cover sinks back a little while the music rests.
const RESTING_SCALE: f32 = 0.965;
const PANEL_FADE: f32 = 60.0;
const HEADER_PADDING: f32 = 16.0;
const PILLS_WIDTH: f32 = 350.0;
const VOLUME_WIDTH: f32 = 158.0;
const VOLUME_MARGIN: f32 = 28.0;
const NOTICE_MARGIN: f32 = 14.0;
const NOTICE_WIDTH: f32 = 440.0;

pub fn show(state: &State, look: Look<'_>, (track, panel): (&Arc<Track>, Option<Panel>)) -> El {
    let layout = FullLayout::of(look.window, state.now_playing.side_panel());
    let theme = look.theme;
    let cloth = theme
        .page_cloth()
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .transition(Transition::opacity())
        .transition_motion(
            theme.motion.or_fade(arrive(OPEN)),
            theme.motion.or_fade(travel(CLOSE)),
        );
    let title = col()
        .w_full()
        .child(song_title::show(state, look, (track, Lettering::SongTitle)));
    let side = layout
        .panel
        .zip(panel)
        .map(|(place, panel)| part(look, 1, side_panel(state, look, (panel, place))));
    let notice = failure::card(state, theme).map(|card| {
        el().absolute(0.0, layout.header_top + HEADER_HEIGHT)
            .w_full()
            .px(NOTICE_MARGIN)
            .justify_center()
            .child(el().w_full().max_w(NOTICE_WIDTH).child(card))
    });
    let list = match panel {
        Some(Panel::Queue) => queue_panel::QUEUE_KEY,
        Some(Panel::Lyrics) | None => LYRICS_KEY,
    };
    el().key("full player")
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .role("dialog")
        .label("Player")
        .modal(false, |state: &mut State| {
            state.close_player();
        })
        .transition(Transition::opacity())
        .transition_motion(rune::Anim::INSTANT, theme.motion.or_fade(travel(CLOSE)))
        // A song held at or past the edge of the queue still scrolls it.
        .wheel_scrolls(list)
        .on_layout_tx(|state: &mut State, [_, _, width, _], tx| {
            state.now_playing.dial.fit(width);
            tx.live_only();
        })
        .child(cloth)
        .children(side)
        .child(record(state, look, &layout))
        .child(part(look, 0, header(state, look, (track, panel, &layout))))
        .child(part(look, 1, placed(title, layout.title)))
        .child(cover(state, look, (track, &layout)))
        .child(part(look, 1, seek_view::over_rim(state, look, &layout)))
        .child(part(look, 2, buttons(state, look, &layout)))
        .child(part(look, 3, lower_row(state, look, track)))
        .children(notice)
}

/// Lets a part of the player arrive in its turn. A fading element is drawn apart from the window
/// first, so each part fades by itself: a layer over the whole player costs a window's memory.
fn part(look: Look<'_>, order: u32, content: El) -> El {
    let rise = Rise {
        delay: FIRST_PART + PART_STAGGER * order,
        distance: PART_RISE,
        ..Rise::default()
    };
    look.theme.motion.rise(content, rise)
}

fn placed(element: El, frame: Frame) -> El {
    element
        .absolute(frame.left, frame.top)
        .size(frame.width, frame.height)
}

fn record(state: &State, look: Look<'_>, layout: &FullLayout) -> El {
    let theme = look.theme;
    let horizon = Horizon {
        width: look.window.0,
        top: layout.horizon_top,
        height: RIM_HEIGHT,
        depth: HorizonDepth::Faded,
    };
    let rising = match theme.motion {
        Motion::Full => Transition::offset(0.0, RIM_HEIGHT),
        Motion::Reduced => Transition::opacity(),
    };
    theme
        .turning_horizon(horizon, &state.now_playing.dial.record_angle)
        .transition(rising)
        .transition_motion(
            theme.motion.or_fade(arrive(OPEN)),
            theme.motion.or_fade(travel(CLOSE)),
        )
}

fn cover(state: &State, look: Look<'_>, (track, layout): (&Track, &FullLayout)) -> El {
    let theme = look.theme;
    let frame = layout.cover;
    let picture = state.cover_of(track, frame.width, look.scale);
    let is_playing = state.playback.player().is_playing();
    let settle = if is_playing {
        overshoot()
    } else {
        arrive(COVER_SETTLE)
    };
    placed(el(), frame)
        .matched(COVER_FLIGHT)
        .matched_motion(travel(OPEN))
        .radius(layout.cover_radius)
        .shadow(18.0, 48.0, theme.color(Ink::Shadow))
        .scale(if is_playing { 1.0 } else { RESTING_SCALE })
        .scale_motion(theme.motion.or_fade(settle))
        .child(theme.rounded_artwork(picture.as_ref(), (frame.width, layout.cover_radius)))
}

fn header(
    state: &State,
    look: Look<'_>,
    (track, panel, layout): (&Track, Option<Panel>, &FullLayout),
) -> El {
    let theme = look.theme;
    let title = match panel {
        None => playing_from(state, track),
        Some(Panel::Lyrics) => "Lyrics".to_owned(),
        Some(Panel::Queue) => "Queue".to_owned(),
    };
    let close = IconButton::new(Glyph::KeyboardArrowDown, "Close player")
        .glyph_size(28.0)
        .show(theme, |state: &mut State, _| {
            state.close_player();
        });
    row()
        .absolute(0.0, layout.header_top)
        .w_full()
        .h(HEADER_HEIGHT)
        .px(HEADER_PADDING)
        .items_center()
        .child(close)
        .child(
            row().grow(1.0).shrink().justify_center().child(
                theme
                    .words(title, Lettering::SmallBold, Ink::TextSecondary)
                    .role("heading"),
            ),
        )
        .child(el().w(PRESS_SIZE))
}

fn playing_from(state: &State, track: &Track) -> String {
    let place = match state.playback.player().origin() {
        None => None,
        Some(QueueOrigin::Songs(_)) => Some("Songs"),
        Some(QueueOrigin::Downloads) => Some("Offline"),
        Some(QueueOrigin::Files) => Some("Files"),
        Some(QueueOrigin::Favorites(_)) => Some("Favorites"),
        Some(QueueOrigin::Album { .. }) => track.album.as_deref(),
        Some(QueueOrigin::Artist { .. }) => track.artist.as_deref(),
        Some(QueueOrigin::Playlist { id, .. }) => state
            .collections
            .playlists()
            .iter()
            .find(|playlist| playlist.id == *id)
            .map(|playlist| playlist.name.as_str()),
    };
    place.map_or_else(
        || "Now playing".to_owned(),
        |place| format!("Playing from {place}"),
    )
}

fn side_panel(state: &State, look: Look<'_>, (panel, place): (Panel, PanelPlace)) -> El {
    let content = match panel {
        Panel::Lyrics => lyrics_panel::show(state, look, place),
        Panel::Queue => queue_panel::show(state, look),
    };
    let background = look.theme.color(Ink::Background);
    let fade = el()
        .pin(Some(0.0), None, Some(0.0), Some(0.0))
        .h(PANEL_FADE)
        .inert()
        .linear_gradient(
            std::f32::consts::PI,
            [(0.0, background.alpha(0.0)), (1.0, background)],
        );
    placed(el(), place.frame)
        .key(format!("{panel:?} panel"))
        .child(el().w_full().h_full().child(content))
        .child(fade)
}

fn buttons(state: &State, look: Look<'_>, layout: &FullLayout) -> El {
    controls::show(state, look, ControlSizes::FULL).absolute(
        (look.window.0 - CONTROLS_WIDTH) / 2.0,
        layout.horizon_top + CONTROLS_DROP,
    )
}

/// Lyrics, Queue and Download in the middle, and the volume at the right.
fn lower_row(state: &State, look: Look<'_>, track: &Arc<Track>) -> El {
    let pills = pills::show(state, look, (track, PillRoom::Wide));
    let bottom = Some(PILLS_BOTTOM);
    let left = (look.window.0 - PILLS_WIDTH) / 2.0;
    el().absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .child(
            el().pin(Some(left), None, None, bottom)
                .w(PILLS_WIDTH)
                .child(pills),
        )
        .child(
            el().pin(None, None, Some(VOLUME_MARGIN), bottom)
                .w(VOLUME_WIDTH)
                .child(volume::show(state, look)),
        )
}
