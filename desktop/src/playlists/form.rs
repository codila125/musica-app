//! Naming a new playlist.

use rune::{El, Tx, col, row};

use crate::state::State;
use crate::ui::button::{Button, ButtonLook};
use crate::ui::field::{FieldKind, FieldState, TextField};
use crate::ui::palette::Ink;
use crate::ui::surface::Availability;
use crate::ui::theme::{ROW_GAP, Theme};
use crate::ui::words::Lettering;

/// Above the field, and its key.
const NAME: &str = "Name";
const FORM_GAP: f32 = 18.0;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Creation {
    #[default]
    Naming,
    Running,
    Failed,
}

#[derive(Debug, Default)]
pub struct PlaylistForm {
    pub name: FieldState,
    pub creation: Creation,
}

impl PlaylistForm {
    /// Empties the form and lets the listener type at once.
    pub fn start(&mut self, tx: &mut Tx) {
        *self = Self::default();
        tx.focus_when_shown(NAME, false);
    }

    fn can_create(&self) -> bool {
        self.creation != Creation::Running && !self.name.text().trim().is_empty()
    }
}

/// Where the listener goes from the form.
#[derive(Clone, Copy, Debug)]
pub struct FormActions {
    pub created: fn(&mut State),
    pub cancelled: fn(&mut State),
}

impl State {
    pub fn create_named_playlist(&mut self, created: fn(&mut Self)) {
        if !self.playlists.form.can_create() {
            return;
        }
        self.playlists.form.creation = Creation::Running;
        let name = self.playlists.form.name.text().trim().to_owned();
        self.create_playlist(&name, move |state, playlist, _| {
            // The listener may have left, or be naming another one by now.
            if state.playlists.form.creation != Creation::Running {
                return;
            }
            if playlist.is_some() {
                state.playlists.form = PlaylistForm::default();
                created(state);
            } else {
                state.playlists.form.creation = Creation::Failed;
            }
        });
    }
}

pub fn new_playlist_form(state: &State, theme: &Theme, actions: FormActions) -> El {
    let form = &state.playlists.form;
    let FormActions { created, cancelled } = actions;
    let field = TextField {
        label: NAME,
        kind: FieldKind::Plain,
        state: &form.name,
    };
    let field = field.show(
        theme,
        |state: &mut State| &mut state.playlists.form.name,
        move |state: &mut State, _| state.create_named_playlist(created),
    );
    let availability = match form.creation {
        Creation::Running => Availability::Busy,
        _ if form.can_create() => Availability::Ready,
        _ => Availability::Disabled,
    };
    let failure = (form.creation == Creation::Failed).then(|| {
        let words = "Couldn’t create this playlist. Try again.";
        theme.paragraph(words, Lettering::Small, Ink::Danger)
    });
    let buttons = row()
        .w_full()
        .justify_end()
        .gap(ROW_GAP)
        .child(Button::new("Cancel").look(ButtonLook::Plain).show(
            theme,
            move |state: &mut State, _| {
                state.playlists.form = PlaylistForm::default();
                cancelled(state);
            },
        ))
        .child(Button::primary("Create").availability(availability).show(
            theme,
            move |state: &mut State, _| {
                state.create_named_playlist(created);
            },
        ));
    col()
        .w_full()
        .gap(FORM_GAP)
        .child(theme.overlay_title("New playlist"))
        .child(field)
        .children(failure)
        .child(buttons)
}
