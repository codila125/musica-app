//! The offer to share what went wrong last time.

use rune::{El, col};

use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize};
use crate::ui::overlay::{Overlay, Place};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::theme::{TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const TITLE: &str = "Something went wrong";
const MESSAGE: &str =
    "Musica hit an unexpected error last time. Share a report so it can be fixed.";
const PICTURE_SIZE: f32 = 128.0;
const GAP: f32 = 16.0;
/// Enough to see what would be shared; the copy holds all of it.
const SHOWN_CHARACTERS: usize = 3000;

impl State {
    pub fn crash_overlay(&self, theme: &Theme) -> Option<El> {
        let report = self.crash_report.found.as_ref()?;
        let shown = self.crash_report.is_text_shown.then(|| {
            let start: String = report.chars().take(SHOWN_CHARACTERS).collect();
            theme.paragraph(start, Lettering::Small, Ink::TextSecondary)
        });
        let show_label = if shown.is_some() {
            "Hide report"
        } else {
            "Show report"
        };
        let picture = shown.is_none().then(|| {
            col()
                .w_full()
                .items_center()
                .child(theme.eclipse(PICTURE_SIZE, None))
        });
        let content = col()
            .w_full()
            .gap(TIGHT_GAP)
            .children(picture)
            .child(theme.overlay_title(TITLE).mt(GAP))
            .child(theme.paragraph(MESSAGE, Lettering::Lead, Ink::TextSecondary))
            .child(
                Button::primary("Report on GitHub")
                    .size(ButtonSize::Large)
                    .glyph(Glyph::Share)
                    .show(theme, Self::open_crash_issue)
                    .mt(GAP),
            )
            .child(Button::new("Copy report").show(theme, Self::copy_crash_report))
            .child(Button::new(show_label).look(ButtonLook::Plain).show(
                theme,
                |state: &mut Self, _| {
                    state.crash_report.is_text_shown = !state.crash_report.is_text_shown;
                },
            ))
            .child(
                Button::new("Close")
                    .look(ButtonLook::Plain)
                    .show(theme, |state: &mut Self, _| state.dismiss_crash_report()),
            )
            .children(shown);
        let overlay = Overlay {
            label: TITLE,
            place: Place::Centred,
        };
        Some(overlay.show(theme, content, Self::dismiss_crash_report))
    }
}
