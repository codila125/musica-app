//! The sign-in dialog.

use rune::{El, col};

use super::{Form, Step, server_name};
use crate::servers::{INSECURE_HTTP_MESSAGE, INSECURE_HTTP_TITLE};
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::field::{FieldKind, FieldOf, FieldState, TextField};
use crate::ui::overlay::{Overlay, Place};
use crate::ui::palette::Ink;
use crate::ui::surface::Availability;
use crate::ui::theme::{TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const PROMISE: &str = "Your password is used once to sign in and never saved.";
const FIELD_GAP: f32 = 12.0;
const GAP: f32 = 18.0;

/// The first sentence says what happened, the rest what to do about it.
fn problem(error: &str) -> (&str, &str) {
    error
        .split_once(". ")
        .unwrap_or(("Couldn’t connect", error))
}

/// What to know before pressing the button: a problem, or how the password is used.
fn notice(theme: &Theme, form: &Form) -> El {
    let warning = |title: &str, message: &str| {
        col()
            .w_full()
            .gap(2.0)
            .role("alert")
            .label(title)
            .child(theme.paragraph(title, Lettering::Name, Ink::Danger))
            .child(theme.paragraph(message, Lettering::Small, Ink::TextSecondary))
    };
    match &form.step {
        Step::Failed(error) => {
            let words = error.to_string();
            let (title, message) = problem(&words);
            warning(title, message)
        }
        Step::Confirming(_) if form.is_confirming() => {
            warning(INSECURE_HTTP_TITLE, INSECURE_HTTP_MESSAGE)
        }
        _ => theme.paragraph(PROMISE, Lettering::Lead, Ink::TextSecondary),
    }
}

fn button_label(form: &Form) -> &'static str {
    match form.step {
        Step::Connecting => "Connecting…",
        Step::Failed(_) => "Try again",
        Step::Confirming(_) if form.is_confirming() => "Connect anyway",
        Step::Editing | Step::Confirming(_) => "Connect",
    }
}

fn field_of(theme: &Theme, (label, state): (&'static str, &FieldState), of: FieldOf<State>) -> El {
    let kind = if label == "Password" {
        FieldKind::Password
    } else {
        FieldKind::Plain
    };
    TextField { label, kind, state }.show(theme, of, State::submit_sign_in)
}

/// The field of the open dialog. A closed dialog has a spare one, so an edit that is still on
/// its way has somewhere to go.
macro_rules! form_field {
    ($name:ident) => {
        |state: &mut State| match &mut state.sign_in.form {
            Some(form) => &mut form.$name,
            None => &mut state.sign_in.spare,
        }
    };
}

fn fields(theme: &Theme, form: &Form) -> El {
    col()
        .w_full()
        .gap(FIELD_GAP)
        .child(field_of(
            theme,
            ("Server address", &form.address),
            form_field!(address),
        ))
        .child(field_of(
            theme,
            ("Username", &form.username),
            form_field!(username),
        ))
        .child(field_of(
            theme,
            ("Password", &form.password),
            form_field!(password),
        ))
}

impl State {
    pub fn sign_in_overlay(&self, theme: &Theme) -> Option<El> {
        let form = self.sign_in.form.as_ref()?;
        let name = server_name(form.kind);
        let availability = if form.step == Step::Connecting {
            Availability::Busy
        } else {
            Availability::Ready
        };
        let title = format!("Connect to {name}");
        let content = col()
            .w_full()
            .gap(TIGHT_GAP)
            .child(theme.overlay_title(&title))
            .child(notice(theme, form))
            .child(fields(theme, form).mt(GAP - TIGHT_GAP))
            .child(
                Button::primary(button_label(form))
                    .size(ButtonSize::Large)
                    .availability(availability)
                    .show(theme, Self::submit_sign_in)
                    .mt(GAP - TIGHT_GAP),
            )
            .child(
                Button::new("Cancel")
                    .look(ButtonLook::Plain)
                    .show(theme, |state: &mut Self, _| state.close_sign_in()),
            );
        let overlay = Overlay {
            label: name,
            place: Place::Centred,
        };
        Some(overlay.show(theme, content, Self::close_sign_in))
    }
}
