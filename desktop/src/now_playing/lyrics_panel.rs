//! The words of the song, line by line as they are sung when their times are known.

use std::time::Duration;

use rune::{Current, El, ScrollSpec, TextStyle, col, el, text};

use super::Look;
use super::layout::PanelPlace;
use super::lyrics::{LYRICS_KEY, Lyrics, line_key};
use crate::lyrics::OnlineLyrics;
use crate::lyrics::lrc::LyricLine;
use crate::state::State;
use crate::ui::motion::travel;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::surface::Availability;
use crate::ui::theme::Theme;
use crate::ui::words::Lettering;

const SEMI_BOLD: f32 = 600.0;
const PLAIN_PADDING: (f32, f32) = (12.0, 72.0);
/// Lets the last line rise as high as the others.
const ROOM_BELOW: f32 = 0.6;
const LINE_GAP: f32 = 18.0;
const SUNG_SCALE: f32 = 1.035;
const SUNG_FOR: Duration = Duration::from_millis(620);
/// Widest line while it is sung, so growing keeps it inside the panel.
const LINE_SHARE: f32 = 1.0 / SUNG_SCALE;

const LOADING_WIDTHS: [f32; 7] = [0.78, 0.62, 0.86, 0.54, 0.72, 0.80, 0.46];
const LOADING_FADE: f32 = 0.12;
const LOADING_HEIGHT: f32 = 22.0;
const LOADING_GAP: f32 = 28.0;

pub fn show(state: &State, look: Look<'_>, place: PanelPlace) -> El {
    let theme = look.theme;
    match state.lyrics().map(AsRef::as_ref) {
        None | Some(Lyrics::Loading) => loading(theme),
        Some(Lyrics::Missing) => {
            let message = match state.online_lyrics() {
                OnlineLyrics::Allowed => "None in your music or on lrclib.net.",
                OnlineLyrics::Off => "None in your music.",
            };
            theme.list_message("No lyrics for this song", message)
        }
        Some(Lyrics::Plain(words)) => col()
            .key(LYRICS_KEY)
            .w_full()
            .h_full()
            .scroll(ScrollSpec::default())
            .child(
                theme
                    .paragraph(words, Lettering::Lead, Ink::Text)
                    .selectable(true)
                    .pt(PLAIN_PADDING.0)
                    .pb(PLAIN_PADDING.1),
            ),
        Some(Lyrics::Synced(lines)) => synced(state, look, (lines, place)),
    }
}

fn synced(state: &State, look: Look<'_>, (lines, place): (&[LyricLine], PanelPlace)) -> El {
    let active = state.now_playing.follow.active();
    let rows = lines.iter().enumerate().map(|(index, line)| {
        let moment = match active {
            Some(active) if index == active => Moment::Now,
            Some(active) if index < active => Moment::Past,
            _ => Moment::Coming,
        };
        sung_line(look.theme, (index, line), (moment, place.lyric_size))
    });
    col()
        .key(LYRICS_KEY)
        .w_full()
        .h_full()
        .scroll(ScrollSpec::default())
        .on_scroll_offset_state(State::hear_lyrics_scroll)
        .child(
            col()
                .w_full()
                .gap(LINE_GAP)
                .pt(PLAIN_PADDING.0)
                .pb(place.frame.height * ROOM_BELOW)
                .children(rows),
        )
}

/// When a line is sung, seen from now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Moment {
    Past,
    Now,
    Coming,
}

impl Moment {
    const fn opacity(self) -> f32 {
        match self {
            Self::Past => 0.55,
            Self::Now => 1.0,
            Self::Coming => 0.85,
        }
    }
}

fn sung_line(
    theme: &Theme,
    (index, line): (usize, &LyricLine),
    (moment, size): (Moment, f32),
) -> El {
    let style = TextStyle::new(size, SEMI_BOLD)
        .lh((size * 1.25).round())
        .tracking(size * -0.02);
    let motion = theme.motion.or_fade(travel(SUNG_FOR));
    let is_sung = moment == Moment::Now;
    let words = text(line.text.clone())
        .font(style)
        .color(theme.color(Ink::Text))
        .w_full()
        .wrap();
    if line.text.is_empty() {
        return el().key(line_key(index)).h((size / 2.0).round());
    }
    let seconds = line.start_seconds;
    let words = el()
        .w_frac(LINE_SHARE)
        .origin(0.0, 0.5)
        .scale(if is_sung { SUNG_SCALE } else { 1.0 })
        .scale_motion(motion)
        .opacity(moment.opacity())
        .opacity_motion(motion)
        .child(words);
    let line = theme
        .pressable(
            el().w_full().radius(10.0).child(words),
            Availability::Ready,
            move |state: &mut State, _| state.sing_from(seconds),
        )
        .key(line_key(index))
        .label(line.text.clone());
    if is_sung {
        line.current(Current::True)
    } else {
        line
    }
}

fn loading(theme: &Theme) -> El {
    let bars = LOADING_WIDTHS
        .into_iter()
        .zip(0_u8..)
        .map(|(width, order)| {
            theme
                .surface(Material::Raised, LOADING_HEIGHT / 2.0)
                .w_frac(width)
                .h(LOADING_HEIGHT)
                .opacity(f32::from(order).mul_add(-LOADING_FADE, 1.0))
        });
    col()
        .key("loading lyrics")
        .role("progressbar")
        .label("Loading lyrics")
        .w_full()
        .pt(24.0)
        .gap(LOADING_GAP)
        .children(bars)
}
