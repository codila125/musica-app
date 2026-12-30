//! The version's row on the settings page.

use rune::El;

use super::UpdateStatus;
use crate::state::State;
use crate::ui::button::{Button, ButtonSize};
use crate::ui::settings_card::SettingsRow;
use crate::ui::surface::Availability;
use crate::ui::theme::Theme;

const RUNNING: &str = env!("CARGO_PKG_VERSION");

impl State {
    pub fn version_row(&self, theme: &Theme) -> El {
        let detail = self.update.words().map_or_else(
            || RUNNING.to_owned(),
            |words| format!("{RUNNING} · {words}"),
        );
        let button = if let UpdateStatus::Available { install, .. } = self.update {
            Button::new("Copy command").size(ButtonSize::Small).show(
                theme,
                move |_: &mut Self, tx| {
                    Self::copy_update_command(install, tx);
                },
            )
        } else {
            let availability = if self.update == UpdateStatus::Checking {
                Availability::Busy
            } else {
                Availability::Ready
            };
            Button::new("Check for updates")
                .size(ButtonSize::Small)
                .availability(availability)
                .show(theme, |state: &mut Self, _| state.check_for_updates())
        };
        SettingsRow {
            detail: Some(&detail),
            ..SettingsRow::new("Version")
        }
        .show(theme, Some(button))
    }
}
