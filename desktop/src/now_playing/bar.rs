//! The small player at the bottom of narrow windows.

use std::f32::consts::{FRAC_PI_2, TAU};
use std::sync::Arc;
use std::time::Duration;

use rune::{El, LineCap, Path, Shape, Transition, canvas_with, col, el, row};

use super::controls::next_button;
use super::dial::Dial;
use super::play_disc::PlayDisc;
use super::pulse::Berth;
use super::{COVER_FLIGHT, Look};
use crate::music::Track;
use crate::shell::layout::MINI_PLAYER_HEIGHT;
use crate::state::State;
use crate::ui::motion::{Motion, arrive};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::surface::Availability;
use crate::ui::theme::{PRESS_SIZE, Theme};
use crate::ui::words::Lettering;

const WIDEST: f32 = 560.0;
const RADIUS: f32 = MINI_PLAYER_HEIGHT / 2.0;
const RING_SIZE: f32 = 52.0;
const RING_WIDTH: f32 = 3.0;
const COVER_SIZE: f32 = 42.0;
/// It lifts towards the player it becomes.
const LEAVE_LIFT: f32 = -60.0;
const LEAVE: Duration = Duration::from_millis(210);
const RETURN: Duration = Duration::from_millis(420);

pub fn show(state: &State, look: Look<'_>, track: &Arc<Track>) -> El {
    let theme = look.theme;
    let leaving = match theme.motion {
        Motion::Full => Transition::opacity().combined(Transition::offset(0.0, LEAVE_LIFT)),
        Motion::Reduced => Transition::opacity(),
    };
    let toggle = PlayDisc {
        size: PRESS_SIZE,
        glyph_size: 28.0,
        material: None,
    };
    let pill = theme
        .surface(Material::Surface, RADIUS)
        .key("mini player")
        .w_full()
        .max_w(WIDEST)
        .h(MINI_PLAYER_HEIGHT)
        .shadow(8.0, 24.0, theme.color(Ink::Shadow))
        .child(
            row()
                .w_full()
                .h_full()
                .items_center()
                .pl(7.0)
                .pr(10.0)
                .child(song(state, look, track))
                .child(toggle.show(state, look))
                .child(next_button(state, look, 26.0)),
        )
        .transition(leaving)
        .transition_motion(
            theme.motion.or_fade(arrive(RETURN)),
            theme.motion.or_fade(arrive(LEAVE)),
        )
        .on_layout_tx(|state: &mut State, _, tx| state.moor(Berth::Bar, tx));
    el().w_full().h_full().justify_center().child(pill)
}

/// The ring, the cover and the words, which together open the player.
fn song(state: &State, look: Look<'_>, track: &Arc<Track>) -> El {
    let theme = look.theme;
    let artist = track.artist.as_ref();
    let words = col()
        .grow(1.0)
        .shrink()
        .child(theme.words(&track.title, Lettering::Name, Ink::Text))
        .children(artist.map(|artist| theme.words(artist, Lettering::Small, Ink::TextSecondary)));
    let open = row()
        .grow(1.0)
        .shrink()
        .h_full()
        .radius(RADIUS)
        .items_center()
        .gap(12.0)
        .child(cover(state, look, track))
        .child(words);
    theme
        .pressable(open, Availability::Ready, |state: &mut State, tx| {
            state.open_player(None, tx);
        })
        .key("Open player")
        .label("Open player")
}

fn cover(state: &State, look: Look<'_>, track: &Track) -> El {
    let theme = look.theme;
    let inset = (RING_SIZE - COVER_SIZE) / 2.0;
    let picture = state.cover_of(track, COVER_SIZE, look.scale);
    let cover = theme
        .rounded_artwork(picture.as_ref(), (COVER_SIZE, COVER_SIZE / 2.0))
        .radius(COVER_SIZE / 2.0)
        .absolute(inset, inset)
        .matched(COVER_FLIGHT);
    el().size(RING_SIZE, RING_SIZE)
        .children(ring(theme, &state.now_playing.dial))
        .child(cover)
}

/// How much of the song has been played, around its cover.
fn ring(theme: &Theme, dial: &Dial) -> [El; 2] {
    let circle = |ink| {
        let color = theme.color(ink);
        canvas_with(move |[width, height], _| {
            let centre = [width / 2.0, height / 2.0];
            let radius = (width - RING_WIDTH) / 2.0;
            let path = Path::arc(centre, radius, -FRAC_PI_2, TAU - FRAC_PI_2);
            Shape::new().stroke_path(&path, RING_WIDTH, LineCap::Round, color)
        })
        .absolute(0.0, 0.0)
        .size(RING_SIZE, RING_SIZE)
    };
    [
        circle(Ink::Track),
        circle(Ink::Liked).live_trim(&dial.elapsed),
    ]
}
