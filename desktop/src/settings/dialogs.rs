//! The questions settings ask before doing something that cannot be taken back.

use rune::{El, Tx, col};

use super::storage::{song_count, summary};
use crate::music::SourceKind;
use crate::sign_in::server_name;
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::overlay::{Overlay, Place};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::{TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const GAP: f32 = 18.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Dialog {
    /// Where a server is, and the way to leave it.
    Server(SourceKind),
    SignOut(SourceKind),
    ClearCache,
}

/// What a dialog says, and the one thing it can do.
struct Question {
    title: String,
    message: String,
    act: (&'static str, ButtonLook),
    /// The way out, which changes nothing.
    stay: &'static str,
}

impl State {
    fn question(&self, dialog: Dialog) -> Question {
        match dialog {
            Dialog::Server(kind) => {
                let server = self.sources.server(kind);
                let address = server.map_or("", |server| server.connection.server_url());
                let address = address.split_once("://").map_or(address, |(_, rest)| rest);
                Question {
                    title: server_name(kind).to_owned(),
                    message: format!("Server {address}"),
                    act: ("Disconnect", ButtonLook::DangerQuiet),
                    stay: "Close",
                }
            }
            Dialog::SignOut(kind) => Question {
                title: format!("Disconnect {}?", server_name(kind)),
                message: "Your login is forgotten. Downloaded songs stay on this computer."
                    .to_owned(),
                act: ("Disconnect", ButtonLook::Danger),
                stay: "Stay connected",
            },
            Dialog::ClearCache => {
                let cache = self.settings.storage.cache;
                Question {
                    title: "Clear the cache?".to_owned(),
                    message: format!(
                        "{} will be removed. Downloaded songs stay.",
                        summary(cache.track_count, cache.size_bytes)
                    ),
                    act: ("Clear cache", ButtonLook::Danger),
                    stay: "Keep it",
                }
            }
        }
    }

    fn answer(&mut self, dialog: Dialog, _: &mut Tx) {
        match dialog {
            Dialog::Server(kind) => self.settings.dialog = Some(Dialog::SignOut(kind)),
            Dialog::SignOut(kind) => self.sign_out(kind),
            Dialog::ClearCache => self.clear_cache(),
        }
    }

    pub fn settings_overlay(&self, theme: &Theme) -> Option<El> {
        let close = |state: &mut Self| state.settings.dialog = None;
        let dialog = self.settings.dialog?;
        let question = self.question(dialog);
        let count = match dialog {
            Dialog::Server(kind) => self.song_count_of(kind),
            Dialog::SignOut(_) | Dialog::ClearCache => None,
        };
        let count = count.map(|count| {
            let words = format!("Connected · {}", song_count(count));
            theme.paragraph(words, Lettering::Small, Ink::TextSecondary)
        });
        let (label, look) = question.act;
        let mut act = Button::new(label).look(look).size(ButtonSize::Large);
        if matches!(dialog, Dialog::Server(_)) {
            act = act.glyph(Glyph::LinkOff);
        }
        let content = col()
            .w_full()
            .gap(TIGHT_GAP)
            .child(theme.overlay_title(&question.title))
            .children(count)
            .child(theme.paragraph(&question.message, Lettering::Lead, Ink::TextSecondary))
            .child(
                act.show(theme, move |state: &mut Self, tx| state.answer(dialog, tx))
                    .mt(GAP),
            )
            .child(Button::new(question.stay).look(ButtonLook::Plain).show(
                theme,
                |state: &mut Self, _| {
                    state.settings.dialog = None;
                },
            ));
        let overlay = Overlay {
            label: &question.title,
            place: Place::Centred,
        };
        Some(overlay.show(theme, content, close))
    }
}
