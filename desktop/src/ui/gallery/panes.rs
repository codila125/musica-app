//! What each pane of the gallery shows.

use rune::{El, col, el, row};

use super::{Gallery, SAMPLE_GAP, shelf};
use crate::state::State;
use crate::ui::button::{Button, ButtonLook, ButtonSize, IconButton};
use crate::ui::choice::{Segment, SegmentedChoice, Switch, SwitchState};
use crate::ui::field::{FieldKind, FieldState, SearchActions, SearchField, TextField};
use crate::ui::message::{MessagePage, Mood};
use crate::ui::notice::{Notice, Notices};
use crate::ui::overlay::{MenuItem, MenuItemLook, Overlay, Place};
use crate::ui::palette::{Ink, PaletteName};
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::record::{Horizon, HorizonDepth};
use crate::ui::settings_card::{SettingsRow, SourceRadio};
use crate::ui::slider::Slider;
use crate::ui::surface::Availability;
use crate::ui::theme::{NOTICE_RADIUS, Theme};
use crate::ui::words::Lettering;

const LOOKS: [(ButtonLook, &str, Glyph); 5] = [
    (ButtonLook::Primary, "Play", Glyph::Play),
    (ButtonLook::Quiet, "Remove", Glyph::Delete),
    (ButtonLook::Plain, "Not now", Glyph::Close),
    (ButtonLook::Danger, "Delete", Glyph::Delete),
    (ButtonLook::DangerQuiet, "Sign out", Glyph::LinkOff),
];
const HORIZON_SIZE: (f32, f32) = (420.0, 150.0);
const FIELD_WIDTH: f32 = 380.0;

const fn nothing(_: &mut State, _: &mut rune::Tx) {}

pub(super) fn buttons(theme: &Theme) -> El {
    let states = [
        ("Ready", Availability::Ready),
        ("Busy", Availability::Busy),
        ("Disabled", Availability::Disabled),
    ];
    let shelves = states.map(|(name, availability)| {
        let samples = LOOKS.map(|(look, label, glyph)| {
            Button::new(label)
                .look(look)
                .glyph(glyph)
                .availability(availability)
                .show(theme, nothing)
                .key(format!("{name} {label}"))
        });
        shelf(theme, name, samples)
    });
    let sizes = [
        ("Small", ButtonSize::Small),
        ("Medium", ButtonSize::Medium),
        ("Regular", ButtonSize::Regular),
        ("Large", ButtonSize::Large),
    ];
    let sizes = sizes.map(|(label, size)| Button::new(label).size(size).show(theme, nothing));
    let icons = [
        IconButton::new(Glyph::Search, "Search"),
        IconButton::new(Glyph::MoreVert, "More").material(Material::Raised),
        IconButton::new(Glyph::Pause, "Pause")
            .material(Material::Play)
            .ink(Ink::OnSun)
            .size(64.0)
            .glyph_size(34.0),
        IconButton::new(Glyph::Shuffle, "Shuffle songs").ink(Ink::Selected),
        IconButton::new(Glyph::Download, "Download").availability(Availability::Busy),
        IconButton::new(Glyph::Next, "Next").availability(Availability::Disabled),
        IconButton::new(Glyph::FavoriteFilled, "Unlike"),
    ];
    col()
        .children(shelves)
        .child(shelf(theme, "Sizes", sizes))
        .child(shelf(
            theme,
            "Icons",
            icons.map(|icon| icon.show(theme, nothing)),
        ))
}

pub(super) fn records(theme: &Theme) -> El {
    let suns = [
        theme.record_disc(120.0, None),
        theme.record_disc(64.0, None),
        theme.artwork(None, 48.0),
        theme.eclipse(120.0, Some(Glyph::WifiOff)),
        theme.eclipse(120.0, None),
        theme.rising_sun(120.0),
        theme.spinner(24.0, Ink::Selected),
    ];
    let (width, height) = HORIZON_SIZE;
    let horizons = [HorizonDepth::Clear, HorizonDepth::Faded].map(|depth| {
        el().size(width, height)
            .clip_rounded(0.0)
            .child(theme.record_horizon(Horizon {
                width,
                top: 10.0,
                height: height - 10.0,
                depth,
            }))
    });
    let previews = PaletteName::ALL.map(|name| {
        let preview = theme.in_palette(name);
        preview
            .surface(Material::Cloth, 14.0)
            .size(150.0, 90.0)
            .center()
            .gap(SAMPLE_GAP)
            .child(preview.record_disc(48.0, None))
            .child(preview.whole_words(name.label(), Lettering::Name, Ink::Text))
    });
    col()
        .child(shelf(theme, "Records and suns", suns))
        .child(shelf(theme, "Horizons", horizons))
        .child(shelf(theme, "Palettes", previews))
}

pub(super) fn words(theme: &Theme) -> El {
    let letterings = [
        ("Headline", Lettering::Headline),
        ("Message", Lettering::Message),
        ("Title", Lettering::Title),
        ("Song title", Lettering::SongTitle),
        ("Sheet title", Lettering::SheetTitle),
        ("Section", Lettering::Section),
        ("Lead", Lettering::Lead),
        ("Default", Lettering::Default),
        ("Name", Lettering::Name),
        ("Small", Lettering::Small),
        ("Small bold", Lettering::SmallBold),
        ("Caption", Lettering::Caption),
        ("12:34 – 11:11", Lettering::Time),
    ];
    col()
        .child(theme.grained(theme.words("Grained title", Lettering::Title, Ink::Text)))
        .child(theme.highlighted(
            "The Dark Side of the Moon",
            "moon dark",
            (Lettering::Name, Ink::Text),
        ))
        .children(letterings.map(|(name, lettering)| theme.words(name, lettering, Ink::Text)))
}

pub(super) fn beginning(theme: &Theme, width: f32) -> El {
    let page = MessagePage {
        title: "Your music, one record away",
        message: "Add a server or a folder on this computer to start listening.",
        mood: Mood::Beginning,
    };
    page.show(
        theme,
        width,
        Some(Button::primary("Add music").show(theme, nothing)),
    )
}

pub(super) fn failure(theme: &Theme, width: f32) -> El {
    let page = MessagePage {
        title: "Your library is out of reach",
        message: "The server did not answer. Check the connection of this computer.",
        mood: Mood::Failure,
    };
    page.show(
        theme,
        width,
        Some(Button::primary("Retry").show(theme, nothing)),
    )
}

/// The room the player has, before it is there.
pub(super) fn player_place(theme: &Theme) -> El {
    theme
        .surface(Material::Surface, NOTICE_RADIUS)
        .w_full()
        .h_full()
        .center()
        .child(theme.words("Player", Lettering::Name, Ink::TextSecondary))
}

pub(super) fn shown_notice(theme: &Theme) -> Option<El> {
    let notice = Notice::new(Glyph::WifiOff, "Couldn't play “Blue in Green”")
        .message("The server did not answer in time.")
        .action("Retry", nothing);
    let mut notices = Notices::default();
    notices.show_without_leaving(notice);
    notices.show_card(theme, |state: &mut State| &mut state.notices)
}

pub(super) fn menu(theme: &Theme) -> El {
    let items = [
        MenuItem::new(Glyph::PlaylistPlay, "Play next", 0),
        MenuItem::new(Glyph::QueueMusic, "Add to queue", 1),
        MenuItem {
            look: MenuItemLook::Selected,
            ..MenuItem::new(Glyph::FavoriteFilled, "In your favorites", 2)
        },
        MenuItem {
            availability: Availability::Busy,
            ..MenuItem::new(Glyph::Download, "Downloading", 3)
        },
        MenuItem {
            look: MenuItemLook::Destructive,
            ..MenuItem::new(Glyph::Delete, "Remove from this computer", 4)
        },
    ];
    let content = col()
        .w_full()
        .children(items.map(|item| item.show(theme, nothing)));
    let menu = Overlay {
        label: "Song",
        place: Place::AtPointer { x: 420.0, y: 180.0 },
    };
    menu.show(theme, content, |state: &mut State| state.gallery = None)
}

impl Gallery {
    pub(super) fn fields(&self, theme: &Theme) -> El {
        let plain = TextField {
            label: "Server address",
            kind: FieldKind::Plain,
            state: &self.address,
        };
        let password = TextField {
            label: "Password",
            kind: FieldKind::Password,
            state: &self.password,
        };
        let fields = [
            plain.show(theme, address_of, nothing),
            password.show(theme, password_of, nothing),
        ]
        .map(|field| el().w(FIELD_WIDTH).child(field));
        let volume = Slider {
            label: "Volume",
            share: self.volume,
        };
        let volume = volume.show(theme, |state: &mut State, share, _| {
            gallery_of(state).volume = share;
        });
        let choices = [Some(0_u8), None].map(|selection| {
            let choice = SegmentedChoice {
                label: "Quality",
                segments: &[
                    Segment {
                        value: 0,
                        label: "Original",
                    },
                    Segment {
                        value: 1,
                        label: "High",
                    },
                    Segment {
                        value: 2,
                        label: "Low",
                    },
                ],
                selection,
                material: Material::Surface,
            };
            choice
                .show(theme, |_: &mut State, _, _| {})
                .w(FIELD_WIDTH)
                .key(format!("quality {selection:?}"))
        });
        col()
            .child(shelf(theme, "Fields", fields))
            .child(shelf(theme, "Choices", choices))
            .child(shelf(theme, "Volume", [el().w(FIELD_WIDTH).child(volume)]))
    }

    pub(super) fn search(&self, theme: &Theme) -> El {
        let search = SearchField {
            query: &self.query,
            placeholder: "Songs, albums and artists",
        };
        search.show(
            theme,
            &SearchActions {
                edit: |state: &mut State| &mut gallery_of(state).query,
                changed: nothing,
                submitted: nothing,
                cancelled: nothing,
            },
        )
    }

    pub(super) fn settings(&self, theme: &Theme) -> El {
        let sort_row = row()
            .w_full()
            .items_center()
            .justify_between()
            .child(theme.sort_control(self.sort, nothing))
            .child(Button::shuffle().show(theme, nothing));
        col()
            .child(sort_row)
            .child(theme.settings_card("Music sources", sources(theme)))
            .child(theme.settings_card("Playback", self.playback(theme)))
    }

    fn playback(&self, theme: &Theme) -> [El; 3] {
        let row = |row: SettingsRow<'static>, state, availability| {
            let switch = Switch {
                label: row.title,
                state,
                availability,
            };
            let switch = switch.show(theme, |state: &mut State, _| {
                let gallery = gallery_of(state);
                gallery.switch = (gallery.switch == SwitchState::Off).into();
            });
            row.show(theme, Some(switch))
        };
        let volume = SettingsRow {
            detail: Some("Every song about as loud as the others"),
            ..SettingsRow::new("Even out volume")
        };
        let report = SettingsRow::new("Report songs to the server");
        let notify = SettingsRow::new("Notifications");
        [
            row(volume, self.switch, Availability::Ready),
            row(report, SwitchState::Off, Availability::Ready),
            row(notify, SwitchState::On, Availability::Disabled),
        ]
    }

    pub(super) fn dialog(&self, theme: &Theme) -> El {
        let field = TextField {
            label: "Name",
            kind: FieldKind::Plain,
            state: &self.address,
        };
        let buttons = row()
            .w_full()
            .justify_end()
            .gap(SAMPLE_GAP)
            .child(
                Button::new("Cancel")
                    .look(ButtonLook::Plain)
                    .show(theme, nothing),
            )
            .child(Button::primary("Create playlist").show(theme, nothing));
        let content = col()
            .w_full()
            .gap(SAMPLE_GAP)
            .child(theme.overlay_title("New playlist"))
            .child(field.show(theme, address_of, nothing))
            .child(buttons);
        let dialog = Overlay {
            label: "New playlist",
            place: Place::Centred,
        };
        dialog.show(theme, content, |state: &mut State| state.gallery = None)
    }
}

fn sources(theme: &Theme) -> [El; 2] {
    let row = |row: SettingsRow<'static>| {
        let radio = SourceRadio {
            label: row.title,
            is_selected: row.is_selected,
            availability: Availability::Ready,
        };
        row.show_pressable(theme, Some(theme.source_radio(radio, nothing)), nothing)
    };
    let server = SettingsRow {
        detail: Some("Navidrome, signed in as sam"),
        glyph: Some(Glyph::Dns),
        is_selected: true,
        ..SettingsRow::new("Home server")
    };
    let folder = SettingsRow {
        detail: Some("1,204 songs"),
        glyph: Some(Glyph::FolderOpen),
        ..SettingsRow::new("Music folder")
    };
    [row(server), row(folder)]
}

pub(super) fn gallery_of(state: &mut State) -> &mut Gallery {
    state
        .gallery
        .get_or_insert_with(|| Gallery::new(super::Pane::Buttons))
}

fn address_of(state: &mut State) -> &mut FieldState {
    &mut gallery_of(state).address
}

fn password_of(state: &mut State) -> &mut FieldState {
    &mut gallery_of(state).password
}
