//! Choosing when the music stops, beside the moon that shows how long is left.

use rune::{El, TextStyle, col, el, row};

use crate::now_playing::{Look, Stage};
use crate::player::Player;
use crate::shell::layout::WindowClass;
use crate::sleep_timer::{
    SLEEP_TIMER_MESSAGE, SLEEP_TIMER_MINUTES, SLEEP_TIMER_TITLE, SleepChoice, SleepTimer,
    TURN_OFF_SLEEP_TIMER,
};
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize, IconButton};
use crate::ui::overlay::{Overlay, Place};
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::{PRESS_SIZE, Theme};
use crate::ui::words::Lettering;

const BUTTON_KEY: &str = "sleep timer";
const TILE_HEIGHT: f32 = 78.0;
const TILE_RADIUS: f32 = 18.0;
const TILE_GAP: f32 = 10.0;

impl State {
    fn choose_sleep(&mut self, choice: SleepChoice) {
        self.play(|player, now| player.start_sleep_timer(choice, now));
        self.close_sleep_menu();
    }

    fn turn_off_sleep(&mut self) {
        self.play(Player::turn_off_sleep_timer);
        self.close_sleep_menu();
    }

    fn close_sleep_menu(&mut self) {
        self.describe_sleep_timer();
        self.now_playing.show_sleep_menu(false);
    }
}

/// A moon that opens the choice; filled with the sun, and the minutes left, while a timer runs.
pub fn button(state: &State, look: Look<'_>, glyph_size: f32) -> El {
    let theme = look.theme;
    let open = |state: &mut State, _: &mut rune::Tx| state.now_playing.show_sleep_menu(true);
    let Some(timer) = state.now_playing.sleep_timer() else {
        return IconButton::new(Glyph::Bedtime, "Sleep timer off")
            .glyph_size(glyph_size)
            .show(theme, open)
            .key(BUTTON_KEY);
    };
    let Some(countdown) = &timer.countdown else {
        return IconButton::new(Glyph::Bedtime, &timer.label)
            .glyph_size(glyph_size)
            .material(Material::Play)
            .ink(Ink::OnSun)
            .show(theme, open)
            .key(BUTTON_KEY);
    };
    let minutes = theme
        .whole_words(countdown, Lettering::SmallBold, Ink::OnSun)
        .font(TextStyle {
            ..Lettering::SmallBold.style().features("'tnum' 1")
        });
    let disc = theme
        .disc(Material::Play, PRESS_SIZE)
        .center()
        .child(minutes);
    theme
        .pressable(disc, Availability::Ready, open)
        .key(BUTTON_KEY)
        .label(&timer.label)
        .help(&timer.label)
}

/// The choice itself, while it is open and its button is on screen.
pub fn overlay(state: &State, look: Look<'_>) -> Option<El> {
    let theme = look.theme;
    let has_button = state.now_playing.stage() != Stage::Docked
        || WindowClass::of_width(look.window.0) == WindowClass::Large;
    if !state.now_playing.is_sleep_menu_open() || !has_button {
        return None;
    }
    let timer = state.playback.player().sleep_timer();
    let chosen = timer.choice();
    let tiles = SLEEP_TIMER_MINUTES.map(|minutes| minutes_tile(theme, minutes, chosen));
    let end_look = if chosen == Some(SleepChoice::EndOfTrack) {
        ButtonLook::Primary
    } else {
        ButtonLook::Quiet
    };
    let end = SleepChoice::EndOfTrack;
    let at_end = Button::new(&end.label())
        .glyph(Glyph::MusicNote)
        .size(ButtonSize::Large)
        .look(end_look)
        .show(theme, move |state: &mut State, _| state.choose_sleep(end));
    let turn_off = (timer != SleepTimer::Off).then(|| {
        Button::new(TURN_OFF_SLEEP_TIMER)
            .look(ButtonLook::DangerQuiet)
            .show(theme, |state: &mut State, _| state.turn_off_sleep())
            .w_full()
            .mt(TILE_GAP)
    });
    let content = col()
        .w_full()
        .child(theme.overlay_title(SLEEP_TIMER_TITLE))
        .child(
            theme
                .paragraph(SLEEP_TIMER_MESSAGE, Lettering::Default, Ink::TextSecondary)
                .mt(4.0),
        )
        .child(row().w_full().gap(TILE_GAP).mt(18.0).children(tiles))
        .child(at_end.w_full().mt(TILE_GAP))
        .children(turn_off);
    let menu = Overlay {
        label: SLEEP_TIMER_TITLE,
        place: Place::Beside(BUTTON_KEY.to_owned()),
    };
    Some(menu.show(theme, content, |state: &mut State| state.close_sleep_menu()))
}

fn minutes_tile(theme: &Theme, minutes: u16, chosen: Option<SleepChoice>) -> El {
    let choice = SleepChoice::Minutes(minutes);
    let is_chosen = chosen == Some(choice);
    let (material, ink) = if is_chosen {
        (Material::Primary, Ink::OnAccent)
    } else {
        (Material::Raised, Ink::Text)
    };
    let words = col()
        .w_full()
        .h_full()
        .center()
        .child(theme.whole_words(minutes.to_string(), Lettering::SongTitle, ink))
        .child(theme.whole_words("min", Lettering::Small, ink));
    let tile = theme
        .surface(material, TILE_RADIUS)
        .w_full()
        .h(TILE_HEIGHT)
        .child(words);
    let label = choice.label();
    let tile = theme
        .pressable(tile, Availability::Ready, move |state: &mut State, _| {
            state.choose_sleep(choice);
        })
        .key(label.clone())
        .role("radio")
        .checked(is_chosen)
        .label(label);
    el().w(0.0).grow(1.0).child(tile)
}
