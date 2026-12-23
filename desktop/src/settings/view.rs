//! The page itself: its cards, in one column or two.

use rune::{Color, El, ScrollSpec, col, el, row};

use super::storage::{limit_label, summary};
use crate::preferences::CacheLimit;
use crate::state::State;
use crate::ui::button::{Button, ButtonLook};
use crate::ui::choice::{Segment, SegmentedChoice, Switch, SwitchState};
use crate::ui::palette::{Ink, PaletteName, ThemePreference};
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::record::{Horizon, HorizonDepth};
use crate::ui::settings_card::SettingsRow;
use crate::ui::surface::Availability;
use crate::ui::theme::{PAGE_MARGIN, TIGHT_GAP, Theme};
use crate::ui::words::Lettering;

const SECTION_GAP: f32 = 24.0;
const COLUMN_GAP: f32 = 40.0;
const WIDEST_COLUMNS: f32 = 1060.0;
const NARROWEST_COLUMN: f32 = 380.0;
/// What a card takes from its column before its rows.
const CARD_SIDES: f32 = 32.0;
const SWATCH_GAP: f32 = 14.0;
const PREVIEW_HEIGHT: f32 = 104.0;
const PREVIEW_RADIUS: f32 = 18.0;
const RIM_TOP: f32 = 53.0;
const SUN_SIZE: f32 = 34.0;
/// The little record is wider than its frame, so its rim runs out of both sides.
const RECORD_WIDTH_RATIO: f32 = 1.4;
const RING: f32 = 3.0;

const LICENCES: &str =
    "https://github.com/codila125/musica-app/blob/preview/THIRD_PARTY_NOTICES.md";

/// How the page is laid out this frame.
#[derive(Clone, Copy, Debug)]
pub struct Layout {
    pub width: f32,
    /// Space kept free at the bottom for the mini player.
    pub bottom: f32,
}

impl Layout {
    fn inside(self) -> f32 {
        (self.width - 2.0 * PAGE_MARGIN).min(WIDEST_COLUMNS)
    }

    /// The player's panel may leave a wide window too little room for two.
    fn has_two_columns(self) -> bool {
        self.inside() >= 2.0 * NARROWEST_COLUMN + COLUMN_GAP
    }

    fn column_width(self) -> f32 {
        let inside = self.inside();
        if self.has_two_columns() {
            (inside - COLUMN_GAP) / 2.0
        } else {
            inside
        }
    }
}

/// What a switch holds, and what changes it.
type Held = (bool, fn(&mut State, bool));

/// A row with a switch at its end.
fn toggle(theme: &Theme, (title, detail): (&'static str, &str), (is_on, change): Held) -> El {
    let switch = Switch {
        label: title,
        state: SwitchState::from(is_on),
        availability: Availability::Ready,
    }
    .show(theme, move |state: &mut State, _| change(state, !is_on));
    SettingsRow {
        detail: Some(detail),
        ..SettingsRow::new(title)
    }
    .show(theme, Some(switch))
}

fn preview(theme: &Theme, name: PaletteName, width: f32) -> El {
    let own = theme.in_palette(name);
    let record_width = width * RECORD_WIDTH_RATIO;
    let record = el()
        .absolute((width - record_width) / 2.0, RIM_TOP)
        .size(record_width, PREVIEW_HEIGHT - RIM_TOP)
        .child(own.record_horizon(Horizon {
            width: record_width,
            top: 0.0,
            height: PREVIEW_HEIGHT - RIM_TOP,
            depth: HorizonDepth::Clear,
        }));
    el().size(width, PREVIEW_HEIGHT)
        .radius(PREVIEW_RADIUS)
        .clip_rounded(PREVIEW_RADIUS)
        .fill(own.color(Ink::Background))
        .child(
            own.disc(Material::SunSmall, SUN_SIZE)
                .absolute((width - SUN_SIZE) / 2.0, RIM_TOP - SUN_SIZE / 2.0),
        )
        .child(record)
}

/// A small picture of a theme, always in that theme's own materials.
fn swatch(theme: &Theme, name: PaletteName, width: f32) -> El {
    let shown = theme.palette.name;
    let is_selected = shown == name;
    let ink = if is_selected {
        Ink::Selected
    } else {
        Ink::TextSecondary
    };
    let edge = if is_selected {
        theme.color(Ink::Accent)
    } else {
        Color::TRANSPARENT
    };
    let picture = el()
        .padding(RING)
        .radius(PREVIEW_RADIUS + RING)
        .border(RING, edge)
        .child(preview(theme, name, width - 2.0 * RING));
    let swatch = col()
        .items_center()
        .gap(TIGHT_GAP)
        .child(picture)
        .child(theme.whole_words(name.label(), Lettering::SmallBold, ink));
    let motion = theme.motion;
    theme
        .pressable(swatch, Availability::Ready, move |state: &mut State, tx| {
            state.choose_theme((name, shown), motion, tx);
        })
        .key(name.label())
        .role("radio")
        .label(name.label())
        .checked(is_selected)
}

impl State {
    fn appearance_card(&self, theme: &Theme, column: f32) -> El {
        let width = (column - CARD_SIDES - 2.0 * SWATCH_GAP) / 3.0;
        let swatches = row()
            .w_full()
            .gap(SWATCH_GAP)
            .py(SWATCH_GAP)
            .role("radiogroup")
            .label("Theme")
            .children(PaletteName::ALL.map(|name| swatch(theme, name, width)));
        let follows = self.appearance.preference == ThemePreference::System;
        let shown = theme.palette.name;
        let switch = Switch {
            label: "Match system",
            state: SwitchState::from(follows),
            availability: Availability::Ready,
        }
        .show(theme, move |state: &mut Self, _| {
            state.set_theme(if follows {
                ThemePreference::Named(shown)
            } else {
                ThemePreference::System
            });
        });
        let matching = SettingsRow {
            detail: Some("Sunset by day, Night in dark mode"),
            ..SettingsRow::new("Match system")
        }
        .show(theme, Some(switch));
        theme.settings_card("Appearance", [swatches, matching])
    }

    fn playback_card(&self, theme: &Theme) -> El {
        let preferences = &self.preferences;
        let rows = [
            toggle(
                theme,
                (
                    "Even out volume",
                    "Turns loud songs down using your server’s loudness data",
                ),
                (
                    preferences.is_normalization_enabled,
                    Self::set_normalization,
                ),
            ),
            toggle(
                theme,
                ("Prepare the next song", "Loads one song ahead"),
                (preferences.is_prefetch_enabled, |state, is_on| {
                    state.prefer(|preferences| preferences.is_prefetch_enabled = is_on);
                }),
            ),
            toggle(
                theme,
                (
                    "Find lyrics online",
                    "Sends the title and artist to lrclib.net when your server has none",
                ),
                (preferences.is_online_lyrics_enabled, |state, is_on| {
                    state.prefer(|preferences| preferences.is_online_lyrics_enabled = is_on);
                }),
            ),
        ];
        theme.settings_card("Playback", rows)
    }

    fn system_card(&self, theme: &Theme) -> El {
        let preferences = &self.preferences;
        let menu_bar = if cfg!(target_os = "macos") {
            ("Menu bar player", "Play and change songs from the menu bar")
        } else {
            ("Tray player", "Play and change songs from the system tray")
        };
        let rows = [
            toggle(
                theme,
                menu_bar,
                (
                    preferences.outside.is_menu_bar_player_enabled,
                    Self::set_menu_bar_player,
                ),
            ),
            toggle(
                theme,
                (
                    "Announce songs",
                    "Shows the next song while you use other apps",
                ),
                (
                    preferences.outside.is_song_notification_enabled,
                    Self::set_song_notifications,
                ),
            ),
            toggle(
                theme,
                ("Open at login", "Starts Musica with your computer"),
                (self.system.is_startup_item, Self::set_startup),
            ),
        ];
        let live_activity = self.has_live_activities().then(|| {
            toggle(
                theme,
                (
                    "Live Activity",
                    "Shows the song and its progress in the menu bar",
                ),
                (
                    preferences.outside.is_live_activity_enabled,
                    Self::set_live_activity,
                ),
            )
        });
        theme.settings_card("This computer", rows.into_iter().chain(live_activity))
    }

    fn storage_card(&self, theme: &Theme) -> El {
        let storage = &self.settings.storage;
        let saved = summary(self.saving.saved().len(), storage.saved_bytes);
        let downloads = SettingsRow {
            detail: Some(&saved),
            glyph: Some(Glyph::DownloadDone),
            ..SettingsRow::new("Downloads")
        }
        .show(theme, None);
        let cached = summary(storage.cache.track_count, storage.cache.size_bytes);
        let segments =
            [CacheLimit::Small, CacheLimit::Medium, CacheLimit::Large].map(|limit| Segment {
                value: limit,
                label: match limit {
                    CacheLimit::Small => "64 MB",
                    CacheLimit::Medium => "256 MB",
                    CacheLimit::Large => "1 GB",
                },
            });
        debug_assert!(segments.iter().all(|s| s.label == limit_label(s.value)));
        let choice = SegmentedChoice {
            label: "Cache size",
            segments: &segments,
            selection: Some(self.preferences.cache_limit),
            material: Material::Cloth,
        }
        .show(theme, |state: &mut Self, limit, _| {
            state.set_cache_limit(limit);
        });
        let availability = if storage.is_clearing {
            Availability::Busy
        } else if storage.cache.track_count == 0 {
            Availability::Disabled
        } else {
            Availability::Ready
        };
        let clear = Button::new("Clear cache")
            .look(ButtonLook::Plain)
            .availability(availability)
            .show(theme, |state: &mut Self, _| {
                state.settings.dialog = Some(super::dialogs::Dialog::ClearCache);
            });
        let heading = SettingsRow {
            detail: Some(&cached),
            ..SettingsRow::new("Playback cache")
        }
        .show(theme, None);
        let cache = col()
            .w_full()
            .gap(TIGHT_GAP)
            .pb(TIGHT_GAP)
            .child(heading)
            .child(theme.paragraph(
                "Choose 256 MB or more to include lossless songs.",
                Lettering::Small,
                Ink::TextSecondary,
            ))
            .child(choice)
            .child(clear);
        theme.settings_card("Storage", [downloads, cache])
    }

    fn about_card(theme: &Theme) -> El {
        let version = SettingsRow {
            detail: Some(env!("CARGO_PKG_VERSION")),
            ..SettingsRow::new("Version")
        }
        .show(theme, None);
        let licences = SettingsRow::new("Open source licences").show_pressable(
            theme,
            Some(theme.glyph(Glyph::ChevronRight, 24.0, Ink::TextSecondary)),
            |state: &mut Self, tx| {
                if let Err(error) = tx.open_url(LICENCES) {
                    log::warn!("the licences page did not open: {error}");
                    state.notify_failure("Couldn’t open your browser", tx);
                }
            },
        );
        theme.settings_card("About", [version, licences])
    }

    pub fn settings_page(&self, theme: &Theme, layout: Layout) -> El {
        let column_width = layout.column_width();
        let column = || col().w(column_width).gap(SECTION_GAP);
        let first = column()
            .child(self.appearance_card(theme, column_width))
            .child(self.source_card(theme));
        let second = column()
            .child(self.playback_card(theme))
            .child(self.system_card(theme))
            .child(self.storage_card(theme))
            .child(Self::about_card(theme));
        let cards = if layout.has_two_columns() {
            row()
                .items_start()
                .gap(COLUMN_GAP)
                .child(first)
                .child(second)
        } else {
            col().gap(SECTION_GAP).child(first).child(second)
        };
        col()
            .key("settings page")
            .w_full()
            .h_full()
            .scroll(ScrollSpec::default())
            .child(theme.title_header("Settings", []))
            .child(cards.px(PAGE_MARGIN).pb(layout.bottom + PAGE_MARGIN))
    }
}

#[cfg(test)]
mod tests;
