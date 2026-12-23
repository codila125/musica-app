//! The Music source card: two kinds of server and the folders on this computer.

use std::path::Path;

use rune::{El, row};

use super::dialogs::Dialog;
use super::servers::ServerCheck;
use super::storage::song_count;
use crate::crash_report::redact::Person;
use crate::music::SourceKind;
use crate::sign_in::server_name;
use crate::state::State;
use crate::ui::button::{Button, ButtonSize, IconButton};
use crate::ui::palette::Ink;
use crate::ui::picture_files::Glyph;
use crate::ui::settings_card::{SettingsRow, SourceRadio};
use crate::ui::surface::Availability;
use crate::ui::theme::{TIGHT_GAP, Theme};

const fn description(kind: SourceKind) -> &'static str {
    match kind {
        SourceKind::Local => "Choose the folders that hold your music",
        SourceKind::Jellyfin => "Your own music server",
        SourceKind::Subsonic => "Navidrome and similar servers",
    }
}

impl State {
    /// How many songs a source holds, once known.
    pub fn song_count_of(&self, kind: SourceKind) -> Option<usize> {
        match (kind, self.settings.servers.get(&kind)) {
            (SourceKind::Local, _) => Some(self.settings.library.song_count),
            (_, Some(ServerCheck::Ready(count))) => Some(*count),
            _ => None,
        }
    }

    fn server_detail(&self, kind: SourceKind) -> String {
        if self.sources.server(kind).is_none() {
            return description(kind).to_owned();
        }
        match self.settings.servers.get(&kind) {
            Some(ServerCheck::Checking) => "Checking…".to_owned(),
            Some(ServerCheck::Ready(count)) => format!("Connected · {}", song_count(*count)),
            Some(ServerCheck::Failed(error)) => error.to_string(),
            None => "Connected".to_owned(),
        }
    }

    fn local_detail(&self) -> String {
        let status = &self.settings.library;
        if status.scans_running > 0 {
            return "Looking for music…".to_owned();
        }
        if self.preferences.music_folders.is_empty() {
            return description(SourceKind::Local).to_owned();
        }
        let songs = format!("{} on this computer", song_count(status.song_count));
        match &status.problem {
            Some(problem) => format!("{songs} · {problem}"),
            None => songs,
        }
    }

    fn radio(&self, theme: &Theme, kind: SourceKind) -> El {
        let radio = SourceRadio {
            label: server_name(kind),
            is_selected: self.sources.active_kind() == Some(kind),
            availability: Availability::Ready,
        };
        theme.source_radio(radio, move |state: &mut Self, _| state.select_source(kind))
    }

    fn server_row(&self, theme: &Theme, kind: SourceKind) -> El {
        let detail = self.server_detail(kind);
        let row = SettingsRow {
            detail: Some(&detail),
            glyph: Some(Glyph::Dns),
            is_selected: self.sources.active_kind() == Some(kind),
            ..SettingsRow::new(server_name(kind))
        };
        let is_signed_in = self.sources.server(kind).is_some();
        let needs_sign_in = !is_signed_in
            || self.settings.servers.get(&kind)
                == Some(&ServerCheck::Failed(
                    crate::servers::ConnectError::InvalidSession,
                ));
        let end = if needs_sign_in {
            let label = format!("Connect {}", server_name(kind));
            Button::new("Connect")
                .size(ButtonSize::Small)
                .show(theme, move |state: &mut Self, _| state.open_sign_in(kind))
                .key(label.clone())
                .label(label)
        } else {
            self.radio(theme, kind)
        };
        if !is_signed_in {
            return row.show(theme, Some(end));
        }
        row.show_pressable(theme, Some(end), move |state: &mut Self, _| {
            state.settings.dialog = Some(Dialog::Server(kind));
        })
    }

    fn local_row(&self, theme: &Theme) -> El {
        let detail = self.local_detail();
        let row = SettingsRow {
            detail: Some(&detail),
            glyph: Some(Glyph::LibraryMusic),
            is_selected: self.sources.active_kind() == Some(SourceKind::Local),
            ..SettingsRow::new(server_name(SourceKind::Local))
        };
        let end = if self.sources.get(SourceKind::Local).is_some() {
            Some(self.radio(theme, SourceKind::Local))
        } else if self.settings.library.scans_running > 0 {
            Some(theme.spinner(24.0, Ink::Selected))
        } else {
            None
        };
        row.show(theme, end)
    }

    fn folder_row(theme: &Theme, folder: &Path) -> El {
        let shown = Person::current().anonymise(&folder.to_string_lossy());
        let label = format!("Remove {shown}");
        let removed = folder.to_owned();
        let remove = IconButton::new(Glyph::Close, &label)
            .ink(Ink::TextSecondary)
            .show(theme, move |state: &mut Self, _| {
                state.remove_folder(&removed);
            });
        SettingsRow {
            glyph: Some(Glyph::FolderOpen),
            ..SettingsRow::new(&shown)
        }
        .show(theme, Some(remove))
    }

    fn folder_buttons(&self, theme: &Theme) -> El {
        let rescan = (!self.preferences.music_folders.is_empty()).then(|| {
            let availability = if self.settings.library.scans_running > 0 {
                Availability::Busy
            } else {
                Availability::Ready
            };
            Button::new("Rescan")
                .size(ButtonSize::Small)
                .glyph(Glyph::Refresh)
                .availability(availability)
                .show(theme, |state: &mut Self, _| state.rescan_music())
        });
        row()
            .w_full()
            .gap(TIGHT_GAP)
            .py(TIGHT_GAP)
            .child(
                Button::new("Add folder")
                    .size(ButtonSize::Small)
                    .glyph(Glyph::Add)
                    .show(theme, Self::choose_folders),
            )
            .children(rescan)
    }

    pub(super) fn source_card(&self, theme: &Theme) -> El {
        let folders = self.preferences.music_folders.iter();
        let mut rows = vec![
            self.server_row(theme, SourceKind::Jellyfin),
            self.server_row(theme, SourceKind::Subsonic),
            self.local_row(theme),
        ];
        rows.extend(folders.map(|folder| Self::folder_row(theme, folder)));
        rows.push(self.folder_buttons(theme));
        theme.settings_card("Music source", rows)
    }
}
