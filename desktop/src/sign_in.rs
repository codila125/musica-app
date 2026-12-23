//! Signing in to a server: what was typed, what became of it, and the dialog that asks.

pub mod view;

use rune::Tx;

use crate::music::SourceKind;
use crate::servers::{ConnectError, Connected, Credentials, connect};
use crate::servers::{needs_insecure_warning, validate_server_url};
use crate::settings::servers::ServerCheck;
use crate::state::State;
use crate::ui::field::FieldState;

/// Logs in and counts the library. Blocks.
pub type Connector = fn(SourceKind, &Credentials) -> Result<Connected, ConnectError>;

#[derive(Debug)]
pub struct SignIn {
    pub form: Option<Form>,
    pub connect: Connector,
    /// Takes the last edit of a field whose dialog has just closed.
    spare: FieldState,
    /// Counts dialogs, so an answer for a closed one is dropped.
    opened: u32,
}

impl Default for SignIn {
    fn default() -> Self {
        Self {
            form: None,
            connect,
            spare: FieldState::default(),
            opened: 0,
        }
    }
}

/// The dialog while it is open. Never `Debug`-printed with what it holds: it has a password.
pub struct Form {
    pub kind: SourceKind,
    pub address: FieldState,
    pub username: FieldState,
    pub password: FieldState,
    pub step: Step,
    number: u32,
}

impl std::fmt::Debug for Form {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Form")
            .field("kind", &self.kind)
            .field("step", &self.step)
            .finish_non_exhaustive()
    }
}

impl Drop for Form {
    fn drop(&mut self) {
        wipe(&mut self.password);
    }
}

/// Writes over the password where it lies before its memory is handed back.
fn wipe(field: &mut FieldState) {
    let mut text = std::mem::take(&mut field.edit.text);
    let length = text.len();
    text.clear();
    text.extend(std::iter::repeat_n('\0', length));
    std::hint::black_box(&text);
    field.edit.clear_history();
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Step {
    Editing,
    /// Warned that this address is not private; pressing again sends the login anyway.
    Confirming(String),
    Connecting,
    Failed(ConnectError),
}

pub const fn server_name(kind: SourceKind) -> &'static str {
    match kind {
        SourceKind::Local => "Music on this computer",
        SourceKind::Jellyfin => "Jellyfin",
        SourceKind::Subsonic => "Subsonic",
    }
}

impl Form {
    /// The warning holds only for the address it was given about.
    pub fn is_confirming(&self) -> bool {
        matches!(&self.step, Step::Confirming(address) if address == self.address.text())
    }
}

impl State {
    pub fn open_sign_in(&mut self, kind: SourceKind) {
        self.sign_in.opened += 1;
        self.sign_in.form = Some(Form {
            kind,
            address: FieldState::default(),
            username: FieldState::default(),
            password: FieldState::default(),
            step: Step::Editing,
            number: self.sign_in.opened,
        });
    }

    pub fn close_sign_in(&mut self) {
        self.sign_in.form = None;
    }

    /// Return or the button: warns about plain HTTP first, then signs in.
    pub fn submit_sign_in(&mut self, _: &mut Tx) {
        let connector = self.sign_in.connect;
        let Some(form) = &mut self.sign_in.form else {
            return;
        };
        if form.step == Step::Connecting {
            return;
        }
        let address = form.address.text().to_owned();
        if let Err(error) = validate_server_url(&address) {
            form.step = Step::Failed(ConnectError::Address(error));
            return;
        }
        if needs_insecure_warning(&address) && !form.is_confirming() {
            form.step = Step::Confirming(address);
            return;
        }
        form.step = Step::Connecting;
        let (kind, number) = (form.kind, form.number);
        let credentials = Credentials {
            server_url: address,
            username: form.username.text().to_owned(),
            password: form.password.text().to_owned(),
        };
        self.executor.run(
            move || connector(kind, &credentials),
            move |state, answer, _| state.signed_in(number, answer),
        );
    }

    fn signed_in(&mut self, number: u32, answer: Result<Connected, ConnectError>) {
        let Some(form) = self
            .sign_in
            .form
            .as_mut()
            .filter(|form| form.number == number)
        else {
            return;
        };
        match answer {
            Ok(connected) => {
                let kind = form.kind;
                self.close_sign_in();
                self.add_server(connected.connection);
                let check = ServerCheck::Ready(connected.track_count);
                self.settings.servers.insert(kind, check);
            }
            Err(error) => form.step = Step::Failed(error),
        }
    }
}

#[cfg(test)]
mod tests;
