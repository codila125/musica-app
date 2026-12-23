//! Where everything in the full player lies, worked out from the size of the window.

use super::seek_curve::{RIM_LIFT, SeekCurve};
use crate::shell::layout::TITLE_STRIP;
use crate::ui::horizon::rim_radius;

pub const HEADER_HEIGHT: f32 = 50.0;
const HEADER_DROP: f32 = 4.0;
/// The song's name and artist.
pub const TITLE_HEIGHT: f32 = 57.0;
const TITLE_GAP: f32 = 18.0;
const SMALLEST_COVER: f32 = 96.0;
/// Largest corner of a cover, as a share of its size.
const ROUNDEST_COVER: f32 = 0.18;
const BODY_GAP: f32 = 8.0;
const BODY_END: f32 = 4.0;

const MARGIN: f32 = 36.0;
const STACKED_MARGIN: f32 = 40.0;
const STACKED_COVER: f32 = 112.0;
/// Windows this much taller than wide put the lyrics below the cover.
const STACKED_SHAPE: f32 = 1.3;
const ROOMY_WIDTH: f32 = 1000.0;
/// Keeps the lyrics off the rim, which falls away towards the edges.
const PANEL_RIM_GAP: f32 = 26.0;

/// How much of the record shows above the lower edge.
pub const RIM_HEIGHT: f32 = 244.0;
/// From the top of the rim down to the play button.
pub const CONTROLS_DROP: f32 = 42.0;
pub const CONTROLS_WIDTH: f32 = 400.0;
pub const PILLS_BOTTOM: f32 = 28.0;
const TIME_WIDTH: f32 = 44.0;
const TIME_GAP: f32 = 14.0;
const TIME_RISE: f32 = 8.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    pub left: f32,
    pub top: f32,
    pub width: f32,
    pub height: f32,
}

/// Whether lyrics or the queue are open beside the cover.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SidePanel {
    Open,
    Closed,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FullLayout {
    pub header_top: f32,
    pub cover: Frame,
    pub cover_radius: f32,
    pub title: Frame,
    pub panel: Option<PanelPlace>,
    /// Where the rim of the record peaks.
    pub horizon_top: f32,
    pub curve: SeekCurve,
    pub times_top: f32,
    /// From each edge of the window to the middle of the time there.
    pub times_inset: f32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PanelPlace {
    pub frame: Frame,
    /// Size of sung lines.
    pub lyric_size: f32,
}

impl FullLayout {
    pub fn of(window: (f32, f32), panel: SidePanel) -> Self {
        let (width, height) = window;
        let horizon_top = height - RIM_HEIGHT;
        let header_top = TITLE_STRIP + HEADER_DROP;
        let top = header_top + HEADER_HEIGHT + BODY_GAP;
        let body = Frame {
            left: 0.0,
            top,
            width,
            height: horizon_top - top - BODY_END,
        };
        let is_stacked = panel == SidePanel::Open && height > width * STACKED_SHAPE;
        let (cover, title, cover_radius, panel) = match panel {
            SidePanel::Closed => cover_alone(body),
            SidePanel::Open if is_stacked => stacked(body),
            SidePanel::Open => beside(body),
        };
        let curve = SeekCurve::over_rim(width);
        Self {
            header_top,
            cover,
            cover_radius: cover_radius.min(cover.width * ROUNDEST_COVER),
            title,
            panel,
            horizon_top,
            curve,
            times_top: horizon_top + curve.end().drop - RIM_LIFT - TIME_RISE,
            times_inset: width / 2.0 - curve.half_width - TIME_GAP - TIME_WIDTH / 2.0,
        }
    }
}

type Body = (Frame, Frame, f32, Option<PanelPlace>);

const fn square(left: f32, top: f32, size: f32) -> Frame {
    Frame {
        left,
        top,
        width: size,
        height: size,
    }
}

const fn below(cover: Frame) -> Frame {
    Frame {
        top: cover.top + cover.height + TITLE_GAP,
        height: TITLE_HEIGHT,
        ..cover
    }
}

fn cover_alone(body: Frame) -> Body {
    const WORDS: f32 = 120.0;
    const SIDES: f32 = 150.0;
    const NARROWEST_TITLE: f32 = 360.0;
    let size = (body.height - WORDS)
        .min(body.width - SIDES)
        .max(SMALLEST_COVER);
    let cover = square((body.width - size) / 2.0, body.top, size);
    let title_width = size.max(NARROWEST_TITLE);
    let title = Frame {
        left: (body.width - title_width) / 2.0,
        width: title_width,
        ..below(cover)
    };
    (cover, title, 26.0, None)
}

fn beside(body: Frame) -> Body {
    const MIDDLE_GAP: f32 = 16.0;
    const COLUMN_GAP: f32 = 56.0;
    let is_roomy = body.width > ROOMY_WIDTH;
    let words = if is_roomy { 96.0 } else { 76.0 };
    let column = body.width / 2.0 - COLUMN_GAP;
    let size = (body.height - words)
        .min(column - BODY_GAP)
        .max(SMALLEST_COVER);
    let left = MARGIN + (column - size) / 2.0;
    let rest = body.height - size - TITLE_GAP - TITLE_HEIGHT;
    let cover = square(left, body.top + (rest / 2.0).max(0.0), size);
    let title = Frame {
        left: MARGIN,
        width: column,
        ..below(cover)
    };
    let panel_left = body.width / 2.0 + MIDDLE_GAP;
    let frame = Frame {
        left: panel_left,
        top: body.top,
        width: body.width - panel_left - MARGIN,
        height: body.height + BODY_END + rim_fall(body.width) - PANEL_RIM_GAP,
    };
    let lyric_size = if is_roomy { 30.0 } else { 24.0 };
    (cover, title, 24.0, Some(PanelPlace { frame, lyric_size }))
}

fn stacked(body: Frame) -> Body {
    let cover = square(STACKED_MARGIN, body.top, STACKED_COVER);
    let title_left = STACKED_MARGIN + STACKED_COVER + TITLE_GAP;
    let title = Frame {
        left: title_left,
        top: body.top + (STACKED_COVER - TITLE_HEIGHT) / 2.0,
        width: body.width - title_left - STACKED_MARGIN,
        height: TITLE_HEIGHT,
    };
    let panel_drop = STACKED_COVER + STACKED_MARGIN;
    let frame = Frame {
        left: STACKED_MARGIN,
        top: body.top + panel_drop,
        width: body.width - STACKED_MARGIN * 2.0,
        height: body.height - panel_drop - PANEL_RIM_GAP,
    };
    let panel = PanelPlace {
        frame,
        lyric_size: 34.0,
    };
    (cover, title, 18.0, Some(panel))
}

/// How far the rim has fallen halfway between the middle and the edge of the window.
fn rim_fall(width: f32) -> f32 {
    let radius = rim_radius(width);
    let sideways = width / 4.0;
    radius - (radius * radius - sideways * sideways).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;

    const WINDOWS: [(f32, f32); 4] = [
        (720.0, 560.0),
        (1000.0, 700.0),
        (1280.0, 820.0),
        (720.0, 1000.0),
    ];

    const fn end(frame: Frame) -> f32 {
        frame.top + frame.height
    }

    #[test]
    fn keeps_the_cover_and_its_words_above_the_record() {
        // Given windows from the smallest to a tall one
        let windows = WINDOWS;

        // When the cover stands alone in each
        let layouts = windows.map(|window| FullLayout::of(window, SidePanel::Closed));

        // Then the words end before the line above the rim
        for layout in layouts {
            assert!(
                end(layout.title) <= layout.horizon_top - RIM_LIFT,
                "{layout:?}"
            );
        }
    }

    #[test]
    fn makes_room_for_lyrics_beside_the_cover() {
        // Given a wide window
        let window = (1280.0, 820.0);

        // When lyrics open
        let layout = FullLayout::of(window, SidePanel::Open);

        // Then the cover stays in the left half and they take the right one
        let panel = layout.panel.unwrap().frame;
        assert!(layout.cover.left + layout.cover.width < 640.0);
        assert_eq!((panel.left, panel.width), (656.0, 588.0));
        assert!(end(layout.title) <= layout.horizon_top);
    }

    #[test]
    fn puts_lyrics_below_the_cover_in_a_tall_window() {
        // Given a window much taller than wide
        let window = (720.0, 1000.0);

        // When lyrics open
        let layout = FullLayout::of(window, SidePanel::Open);

        // Then they start below a small cover and end above the record
        let panel = layout.panel.unwrap().frame;
        assert!(panel.top >= end(layout.cover));
        assert!(end(panel) < layout.horizon_top);
    }

    #[test]
    fn keeps_the_times_inside_the_window() {
        // Given windows of every shape
        let windows = WINDOWS;

        // When they are laid out
        let insets = windows
            .map(|window| FullLayout::of(window, SidePanel::Closed).times_inset - TIME_WIDTH / 2.0);

        // Then the times keep clear of the edges and of the line
        assert!(insets.iter().all(|inset| *inset >= 16.0), "{insets:?}");
    }
}
