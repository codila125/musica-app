//! One song in a list.

use rune::{El, PointerPress, col, el, row};

use super::look::Look;
use super::playing_bars::playing_bars;
use super::song_order::duration;
use super::song_queue::{SongPlay, SongReference};
use crate::music::Track;
use crate::state::State;
use crate::ui::button::IconButton;
use crate::ui::overlay::Place;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;
use crate::ui::theme::{PAGE_MARGIN, ROW_GAP};
use crate::ui::words::Lettering;

pub const SONG_ROW_HEIGHT: f32 = 66.0;
const COVER_SIZE: f32 = 48.0;
const COVER_RADIUS: f32 = 9.0;
const NUMBER_WIDTH: f32 = 22.0;
const LINE_GAP: f32 = 1.0;
/// The three dots stand close to the edge, as their own box is wider than they are.
const END_PADDING: f32 = 4.0;
const DOTS_SIZE: f32 = 22.0;
/// A row is wide, so it gives less than a button when pressed.
const PRESSED_SCALE: f32 = 0.985;

/// What a song's row starts with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RowStart {
    Cover,
    /// Its place on the album.
    Number(usize),
}

#[derive(Clone, Debug)]
pub struct SongRow<'a> {
    pub track: &'a Track,
    pub song: SongReference,
    pub start: RowStart,
}

/// Unique in a list, even when a playlist holds a song twice.
pub fn row_key(track: &Track) -> String {
    let entry = track.playlist_entry_id.as_deref().unwrap_or_default();
    format!("song {} {entry}", track.id)
}

impl SongRow<'_> {
    pub fn show(self, state: &State, look: &Look) -> El {
        let Self { track, song, start } = self;
        let theme = &look.theme;
        let play = state.song_play(track);
        let query = state.library.search.query();
        let ink = if play == SongPlay::Other {
            Ink::Text
        } else {
            Ink::Selected
        };
        let artist = track.artist.as_deref().map(|artist| {
            let look = (Lettering::Small, Ink::TextSecondary);
            theme.highlighted(artist, query, look)
        });
        let words = col()
            .grow(1.0)
            .shrink()
            .min_w(0.0)
            .gap(LINE_GAP)
            .child(theme.highlighted(&track.title, query, (Lettering::Name, ink)))
            .children(artist);
        let length = theme.whole_words(
            duration(track.duration_ms),
            Lettering::Time,
            Ink::TextSecondary,
        );
        let dots = format!("menu of {}", row_key(track));
        let (pressed, asked) = (song.clone(), song.clone());
        let line = row()
            .w_full()
            .h(SONG_ROW_HEIGHT)
            .items_center()
            .gap(ROW_GAP)
            .pl(PAGE_MARGIN)
            .pr(END_PADDING)
            .child(row_start(state, look, (track, start, play)))
            .child(words)
            .child(length)
            .child(dots_button(look, &track.title, (song, dots)));
        let label = track.artist.as_deref().map_or_else(
            || track.title.clone(),
            |artist| format!("{}, {artist}", track.title),
        );
        theme
            .pressable(line, Availability::Ready, move |state: &mut State, _| {
                state.press_song(&pressed);
            })
            .press_scale(PRESSED_SCALE)
            .label(label)
            .on_secondary_press(move |state: &mut State, press: PointerPress, _| {
                let place = Place::AtPointer {
                    x: press.x,
                    y: press.y,
                };
                state.open_track_menu(&asked, place);
            })
    }
}

/// Left out of the keyboard's way: the menu key opens the same menu from the row.
fn dots_button(look: &Look, title: &str, (song, key): (SongReference, String)) -> El {
    let anchor = key.clone();
    IconButton::new(Glyph::MoreVert, &format!("Actions for {title}"))
        .glyph_size(DOTS_SIZE)
        .ink(Ink::TextSecondary)
        .show(&look.theme, move |state: &mut State, _| {
            state.open_track_menu(&song, Place::Beside(anchor.clone()));
        })
        .key(key)
        .focusable(false)
}

fn row_start(state: &State, look: &Look, (track, start, play): (&Track, RowStart, SongPlay)) -> El {
    let theme = &look.theme;
    let is_current = play != SongPlay::Other;
    match start {
        RowStart::Number(number) => {
            let mark = if is_current {
                playing_bars(theme, play)
            } else {
                theme.whole_words(number.to_string(), Lettering::Time, Ink::TextSecondary)
            };
            el().w(NUMBER_WIDTH).center().child(mark)
        }
        RowStart::Cover => {
            let cover = look.cover(state, track.artwork_url.as_deref(), COVER_SIZE);
            // A song without a cover shows a record there, which is round.
            let shade_radius = if cover.is_some() {
                COVER_RADIUS
            } else {
                COVER_SIZE / 2.0
            };
            let bars = is_current.then(|| {
                el().absolute(0.0, 0.0)
                    .size(COVER_SIZE, COVER_SIZE)
                    .radius(shade_radius)
                    .fill(theme.color(Ink::Backdrop))
                    .center()
                    .child(playing_bars(theme, play))
            });
            el().size(COVER_SIZE, COVER_SIZE)
                .child(theme.artwork(cover.as_ref(), COVER_SIZE))
                .children(bars)
        }
    }
}
