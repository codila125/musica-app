//! The line of the song: over the rim of the record in the full player, straight in the panel.

use std::time::{Duration, Instant};

use rune::{
    Align, Color, Cursor, Drag, El, LineCap, LiveText, Phase, Shape, Tx, canvas_with, el, row,
};

use super::Look;
use super::dial::Dial;
use super::layout::FullLayout;
use super::seek_curve::{RIM_LIFT, RIM_SUN_RADIUS, SeekCurve};
use crate::state::State;
use crate::ui::horizon::rim_point_at;
use crate::ui::motion::travel;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::slider::Share;
use crate::ui::theme::{PRESS_SIZE, Theme};
use crate::ui::words::Lettering;

const RIM_STEPS: u8 = 120;
const RIM_LINE_WIDTH: f32 = 5.0;
/// Room above and below the line, for the sun and for the pointer.
const RIM_MARGIN: f32 = 26.0;
const LINE_WIDTH: f32 = 3.0;
const LINE_SUN_RADIUS: f32 = 14.0;
/// Light of the sun on the ground below it: how wide, and how far down.
const GLINTS: [(f32, f32); 2] = [(18.0, 5.0), (9.0, 11.0)];
const GLINT_HEIGHT: f32 = 2.5;
const HELD_SCALE: f32 = 1.2;
const GROW: Duration = Duration::from_millis(180);
const TIME_SIZE: (f32, f32) = (52.0, 18.0);

/// The line over the rim, with the times at both ends.
pub fn over_rim(state: &State, look: Look<'_>, layout: &FullLayout) -> El {
    let theme = look.theme;
    let dial = &state.now_playing.dial;
    let curve = layout.curve;
    let times = [(&dial.position, true), (&dial.duration, false)].map(|(time, is_left)| {
        let inset = layout.times_inset - TIME_SIZE.0 / 2.0;
        let (left, right) = if is_left {
            (Some(inset), None)
        } else {
            (None, Some(inset))
        };
        time_text(theme, time)
            .align(Align::Center)
            .pin(left, Some(layout.times_top), right, None)
    });
    let height = RIM_MARGIN.mul_add(2.0, curve.end().drop);
    let line = seekable(state, look, move |drag| {
        let offset = drag.x - drag.w / 2.0;
        let is_near = curve.is_near(offset, drag.y - RIM_MARGIN);
        (is_near, curve.share_at(offset))
    })
    .absolute(0.0, layout.horizon_top - RIM_LIFT - RIM_MARGIN)
    .w_full()
    .h(height)
    .child(rim_stroke(curve, theme.color(Ink::Track)))
    .child(rim_stroke(curve, theme.color(Ink::Liked)).live_trim(&dial.elapsed))
    .child(rim_sun(state, look, curve));
    el().absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .child(line)
        .children(times)
}

/// The straight line in the panel, with the times below it.
pub fn straight(state: &State, look: Look<'_>) -> El {
    let theme = look.theme;
    let dial = &state.now_playing.dial;
    let sun = half_sun(state, look, LINE_SUN_RADIUS)
        .absolute(-LINE_SUN_RADIUS, PRESS_SIZE / 2.0 - LINE_SUN_RADIUS)
        .live_offset(&dial.sun_shift);
    let glints = GLINTS.map(|(width, drop)| {
        el().absolute(-width / 2.0, PRESS_SIZE / 2.0 + drop)
            .size(width, GLINT_HEIGHT)
            .radius(GLINT_HEIGHT / 2.0)
            .fill(theme.color(Ink::Liked).alpha(0.55))
            .live_offset(&dial.sun_shift)
    });
    let line = seekable(state, look, |drag| (true, Dial::share_on_line(drag.x)))
        .w(Dial::LINE_LENGTH)
        .h(PRESS_SIZE)
        .child(line_stroke(theme.color(Ink::Track)))
        .child(line_stroke(theme.color(Ink::Liked)).live_trim(&dial.elapsed))
        .children(glints)
        .child(sun);
    let times = row()
        .w_full()
        .justify_between()
        .child(time_text(theme, &dial.position))
        .child(time_text(theme, &dial.duration).align(Align::End));
    rune::col().w(Dial::LINE_LENGTH).child(line).child(times)
}

/// What takes the pointer and the arrow keys. `place` tells whether a press is meant for the
/// line, and where on it.
fn seekable(state: &State, look: Look<'_>, place: impl Fn(&Drag) -> (bool, Share) + 'static) -> El {
    let progress = state.playback.player().progress(Instant::now());
    let line = el()
        .key("Playback position")
        .role("slider")
        .label("Playback position")
        .range_value(progress.position_seconds, 0.0, progress.duration_seconds)
        .live_range_value(&state.now_playing.dial.seconds);
    if progress.duration_seconds <= 0.0 {
        return line.disabled(true);
    }
    look.theme
        .focusable(line)
        .radius(PRESS_SIZE / 2.0)
        .cursor(Cursor::Pointer)
        .on_drag(move |state: &mut State, drag, tx| {
            let (is_near, share) = place(drag);
            match drag.phase {
                Phase::Down if !is_near => tx.live_only(),
                Phase::Up if drag.cancelled() => state.drop_sun(),
                phase => state.drag_sun(share, phase, tx),
            }
        })
        .on_step(|state: &mut State, steps, _: &mut Tx| state.step_sun(steps))
        .on_set_value(|state: &mut State, seconds, _| state.seek_to(seconds))
}

fn rim_stroke(curve: SeekCurve, color: Color) -> El {
    canvas_with(move |[width, _], _| {
        // Short enough that no corner shows between two of them.
        let points: Vec<[f32; 2]> = (0..=RIM_STEPS)
            .map(|step| {
                let share = Share::new(f32::from(step) / f32::from(RIM_STEPS));
                let point = rim_point_at(curve.angle_at(share), curve.radius);
                [width / 2.0 + point.offset, RIM_MARGIN + point.drop]
            })
            .collect();
        Shape::new().stroke(points, RIM_LINE_WIDTH, color)
    })
    .absolute(0.0, 0.0)
    .w_full()
    .h_full()
}

fn line_stroke(color: Color) -> El {
    canvas_with(move |[width, height], _| {
        let middle = height / 2.0;
        Shape::new().line(
            [0.0, middle],
            [width, middle],
            LINE_WIDTH,
            LineCap::Round,
            color,
        )
    })
    .absolute(0.0, 0.0)
    .w_full()
    .h_full()
}

/// Stands on the rim and leans with it: it turns about the middle of the record.
fn rim_sun(state: &State, look: Look<'_>, curve: SeekCurve) -> El {
    let pivot = (RIM_SUN_RADIUS + curve.radius) / RIM_SUN_RADIUS;
    half_sun(state, look, RIM_SUN_RADIUS)
        .absolute(0.0, RIM_MARGIN - RIM_SUN_RADIUS)
        .left_frac(0.5)
        .ml(-RIM_SUN_RADIUS)
        .origin(0.5, pivot)
        .live_rotation(&state.now_playing.dial.sun_angle)
}

/// The upper half of the sun, a little larger while it is held.
fn half_sun(state: &State, look: Look<'_>, radius: f32) -> El {
    let theme = look.theme;
    let scale = if state.is_sun_held() { HELD_SCALE } else { 1.0 };
    let rising = el()
        .size(radius * 2.0, radius)
        .clip_rounded(0.0)
        .origin(0.5, 1.0)
        .scale(scale)
        .scale_motion(theme.motion.or_fade(travel(GROW)))
        .child(
            theme
                .disc(Material::SunSmall, radius * 2.0)
                .absolute(0.0, 0.0),
        );
    el().size(radius * 2.0, radius).inert().child(rising)
}

fn time_text(theme: &Theme, time: &LiveText) -> El {
    theme
        .whole_words(&*time.get(), Lettering::Time, Ink::TextSecondary)
        .size(TIME_SIZE.0, TIME_SIZE.1)
        .live_text(time)
}
