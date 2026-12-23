//! What opens over the playlists: a playlist's menu, the new one's form and the last question
//! before one is deleted.

use rune::{El, col, row};

use super::form::{FormActions, new_playlist_form};
use super::{Deletion, Question};
use crate::music::PlaylistSummary;
use crate::state::State;
use crate::ui::button::{Button, ButtonLook};
use crate::ui::overlay::{MenuItem, MenuItemLook, Overlay, Place};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::surface::Availability;
use crate::ui::theme::{ROW_GAP, Theme};
use crate::ui::words::Lettering;

const ECLIPSE_SIZE: f32 = 88.0;
const LINE_GAP: f32 = 8.0;
const BUTTON_GAP: f32 = 22.0;

pub fn overlay(state: &State, theme: &Theme) -> Option<El> {
    let (label, place, content) = match &state.playlists.open {
        Question::Closed => return None,
        Question::Menu(playlist, place) => {
            let label = format!("Actions for playlist {}", playlist.name);
            (label, place.clone(), menu(theme, playlist))
        }
        Question::Creating => {
            let form = new_playlist_form(state, theme, FORM_ACTIONS);
            ("New playlist".to_owned(), Place::Centred, form)
        }
        Question::Deleting(playlist, deletion) => {
            let label = format!("Delete “{}”?", playlist.name);
            let content = deletion_question(theme, &label, *deletion);
            (label, Place::Centred, content)
        }
    };
    let card = Overlay {
        label: &label,
        place,
    };
    Some(card.show(theme, content, State::close_playlist_question))
}

const FORM_ACTIONS: FormActions = FormActions {
    created: State::close_playlist_question,
    cancelled: State::close_playlist_question,
};

fn menu(theme: &Theme, playlist: &PlaylistSummary) -> El {
    let delete = MenuItem {
        look: MenuItemLook::Destructive,
        ..MenuItem::new(Glyph::Delete, "Delete playlist", 0)
    };
    col()
        .w_full()
        .child(theme.overlay_title(&playlist.name).mb(LINE_GAP))
        .child(delete.show(theme, |state: &mut State, _| state.ask_to_delete()))
}

fn deletion_question(theme: &Theme, title: &str, deletion: Deletion) -> El {
    let words = "This removes the playlist from your server. The songs stay in your library.";
    let is_running = deletion == Deletion::Running;
    let (label, availability) = if is_running {
        ("Deleting…", Availability::Busy)
    } else {
        ("Delete", Availability::Ready)
    };
    let failure = (deletion == Deletion::Failed).then(|| {
        let words = "Couldn’t delete this playlist. Try again.";
        theme.paragraph(words, Lettering::Small, Ink::Danger)
    });
    let cancel =
        Button::new("Cancel")
            .look(ButtonLook::Quiet)
            .show(theme, |state: &mut State, _| {
                state.close_playlist_question();
            });
    let delete = Button::new(label)
        .look(ButtonLook::Danger)
        .availability(availability)
        .show(theme, |state: &mut State, _| state.delete_asked_playlist());
    col()
        .w_full()
        .gap(LINE_GAP)
        .child(
            theme
                .eclipse(ECLIPSE_SIZE, Some(Glyph::Delete))
                .mb(LINE_GAP),
        )
        .child(theme.overlay_title(title))
        .child(theme.paragraph(words, Lettering::Default, Ink::TextSecondary))
        .children(failure)
        .child(
            row()
                .w_full()
                .justify_end()
                .gap(ROW_GAP)
                .mt(BUTTON_GAP)
                .child(cancel)
                .child(delete),
        )
}
