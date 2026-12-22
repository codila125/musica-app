//! How a song's menu looks.

use rune::{El, col, row};

use super::{Action, OpenMenu, Step};
use crate::library::look::Look;
use crate::library::song_order::duration;
use crate::music::Track;
use crate::playlists::form::{FormActions, new_playlist_form};
use crate::state::State;
use crate::state::paged_list::Loading;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::overlay::{MenuItem, MenuItemLook, Overlay};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::{ROW_GAP, TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const COVER_SIZE: f32 = 56.0;
const LINE_GAP: f32 = 2.0;
const HEADING_GAP: f32 = 16.0;

/// The menu, while it is open.
pub fn overlay(state: &State, look: &Look) -> Option<El> {
    let menu = state.track_menu.0.as_ref()?;
    let content = match menu.step {
        Step::Actions => actions(state, look, menu),
        Step::Playlists => playlists(state, &look.theme),
        Step::NewPlaylist => new_playlist_form(state, &look.theme, FORM_ACTIONS),
    };
    let card = Overlay {
        label: &format!("Actions for {}", menu.track.title),
        place: menu.place.clone(),
    };
    Some(card.show(&look.theme, content, State::close_track_menu))
}

const FORM_ACTIONS: FormActions = FormActions {
    created: |state| state.show_menu_step(Step::Playlists),
    cancelled: |state| state.show_menu_step(Step::Playlists),
};

fn heading(state: &State, look: &Look, track: &Track) -> El {
    let theme = &look.theme;
    let cover = look.cover(state, track.artwork_url.as_deref(), COVER_SIZE);
    let format = track.format.as_deref().map(str::to_uppercase);
    let details = [
        track.artist.clone(),
        format,
        Some(duration(track.duration_ms)),
    ];
    let details = details.into_iter().flatten().collect::<Vec<_>>();
    row()
        .w_full()
        .items_center()
        .gap(ROW_GAP)
        .mb(HEADING_GAP)
        .child(theme.artwork(cover.as_ref(), COVER_SIZE))
        .child(
            col()
                .grow(1.0)
                .shrink()
                .gap(LINE_GAP)
                .child(theme.words(&track.title, Lettering::Name, Ink::Text))
                .child(theme.words(details.join(" · "), Lettering::Small, Ink::TextSecondary)),
        )
}

fn actions(state: &State, look: &Look, menu: &OpenMenu) -> El {
    let theme = &look.theme;
    let actions = state.song_actions(&menu.song, &menu.track);
    let items = actions.into_iter().zip(0..).map(|(action, order)| {
        let item = MenuItem {
            look: action.look(),
            ..MenuItem::new(action.glyph(), action.label(), order)
        };
        item.show(theme, move |state: &mut State, _| {
            state.do_song_action(action);
        })
    });
    col()
        .w_full()
        .child(heading(state, look, &menu.track))
        .child(theme.divider().mb(TIGHT_GAP))
        .children(items)
}

fn playlists(state: &State, theme: &Theme) -> El {
    let is_loading = state.collections.loading() == Loading::First;
    let items = state
        .collections
        .playlists()
        .iter()
        .zip(0..)
        .map(|(playlist, order)| {
            let id = playlist.id.clone();
            let item = MenuItem {
                look: MenuItemLook::Plain,
                ..MenuItem::new(Glyph::QueueMusic, &playlist.name, order)
            };
            item.show(theme, move |state: &mut State, _| state.add_song_to(&id))
                .key(format!("add to {}", playlist.id))
        });
    let new = Button::new("New playlist")
        .look(ButtonLook::Quiet)
        .size(ButtonSize::Medium)
        .glyph(Glyph::Add)
        .show(theme, |state: &mut State, tx| state.name_new_playlist(tx));
    col()
        .w_full()
        .child(
            theme
                .overlay_title(Action::AddToPlaylist.label())
                .mb(TIGHT_GAP),
        )
        .children(is_loading.then(|| theme.spinner(24.0, Ink::Selected).my(TIGHT_GAP)))
        .children(items)
        .child(row().w_full().mt(HEADING_GAP).child(new))
}
