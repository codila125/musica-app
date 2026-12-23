//! The first page of the playlists.

use rune::{El, GrowthSpec, PointerPress, col, el, row};

use super::LIST_KEY;
use crate::library::long_list::{arriving, long_list};
use crate::library::look::Look;
use crate::library::song_order::song_count;
use crate::music::{PlaylistSummary, SourceKind};
use crate::shell::tabs::Tab;
use crate::state::State;
use crate::state::paged_list::Loading;
use crate::ui::button::{Button, ButtonLook, ButtonSize, IconButton};
use crate::ui::message::{MessagePage, Mood};
use crate::ui::overlay::Place;
use crate::ui::palette::Ink;
use crate::ui::picture_files::{Glyph, Material};
use crate::ui::surface::Availability;
use crate::ui::theme::{OVERLAY_RADIUS, PAGE_MARGIN, ROW_GAP};
use crate::ui::words::Lettering;

const CARD_HEIGHT: f32 = 210.0;
const CARD_RECORD: f32 = 278.0;
/// Where the record runs off the card.
const CARD_RECORD_TOP: f32 = -34.0;
const CARD_RECORD_RIGHT: f32 = 74.0;
const CARD_PADDING: f32 = 18.0;
const HEART_SIZE: f32 = 30.0;
const HEADING_HEIGHT: f32 = 66.0;
const TOP_HEIGHT: f32 = CARD_HEIGHT + HEADING_HEIGHT;
const ROW_HEIGHT: f32 = 78.0;
const ROW_RECORD: f32 = 64.0;
const END_PADDING: f32 = 4.0;
const OUTLINE_WIDTH: f32 = 2.0;
const DASH: f32 = 6.0;
const MESSAGE_HEIGHT: f32 = 300.0;
const PRESSED_SCALE: f32 = 0.985;

pub fn show(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    let source = state.sources.active_kind();
    let has_playlists = source.is_some_and(|source| source != SourceKind::Local);
    let new = has_playlists.then(|| {
        Button::primary("New")
            .size(ButtonSize::Medium)
            .glyph(Glyph::Add)
            .show(theme, |state: &mut State, tx| state.ask_new_playlist(tx))
            .label("New playlist")
    });
    let page = col()
        .w_full()
        .h_full()
        .child(theme.title_header(Tab::Playlists.label(), new));
    if source.is_none() {
        return page.child(no_source(look));
    }
    page.child(list(state, look))
}

fn no_source(look: &Look) -> El {
    let add = Button::primary("Add music source").show(&look.theme, |state: &mut State, _| {
        state.select_tab(Tab::Settings);
    });
    let message = MessagePage {
        title: "Bring your music",
        message: "Your favorites and playlists show up here once there is some.",
        mood: Mood::Beginning,
    };
    let message = message.show(&look.theme, look.width, Some(add));
    el().w_full().grow(1.0).shrink().min_h(0.0).child(message)
}

/// The favorites card comes first, then the playlists or a word about why there are none.
fn list(state: &State, look: &Look) -> El {
    let count = state.collections.playlists().len();
    let look_of_rows = look.clone();
    let rows = col()
        .growth(GrowthSpec::default())
        .virtual_rows(
            count.max(1) + 1,
            ROW_HEIGHT,
            |state: &State, place| {
                let playlist = place.checked_sub(1);
                let playlist = playlist.and_then(|place| state.collections.playlists().get(place));
                playlist
                    .map_or_else(
                        || format!("line {place}"),
                        |playlist| format!("playlist {}", playlist.id),
                    )
                    .into()
            },
            move |state: &State, place| {
                let look = &look_of_rows;
                let Some(playlist) = place.checked_sub(1) else {
                    return top(state, look);
                };
                let entry = state.collections.playlists().get(playlist).map_or_else(
                    || instead_of_rows(state, look),
                    |playlist| playlist_row(look, playlist),
                );
                arriving(state, look, (LIST_KEY, place), entry)
            },
        )
        .virtual_row_heights(move |_: &State, place| match place {
            0 => TOP_HEIGHT,
            _ if count == 0 => MESSAGE_HEIGHT,
            _ => ROW_HEIGHT,
        })
        .virtual_row_heights_version(count);
    long_list(look, (LIST_KEY, "Playlists"), rows)
}

fn top(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    let heading = theme.words("Your playlists", Lettering::Section, Ink::Text);
    col()
        .w_full()
        .h(TOP_HEIGHT)
        .child(favorites_card(state, look))
        .child(
            row()
                .h(HEADING_HEIGHT)
                .items_end()
                .pb(12.0)
                .px(PAGE_MARGIN)
                .child(heading.role("heading").label("Your playlists")),
        )
}

fn favorites_card(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    let width = PAGE_MARGIN.mul_add(-2.0, look.width);
    let count = (state.collections.loading() == Loading::Idle)
        .then(|| song_count(state.collections.favorite_count()));
    let record = theme
        .record_disc(CARD_RECORD, None)
        .absolute(width + CARD_RECORD_RIGHT - CARD_RECORD, CARD_RECORD_TOP);
    let words = col()
        .child(theme.words("Favorites", Lettering::SheetTitle, Ink::Text))
        .child(theme.words(
            count.clone().unwrap_or_default(),
            Lettering::Small,
            Ink::TextSecondary,
        ));
    let card = theme
        .surface(Material::Surface, OVERLAY_RADIUS)
        .size(width, CARD_HEIGHT)
        .clip_rounded(OVERLAY_RADIUS)
        .child(record)
        .child(
            col()
                .h_full()
                .justify_between()
                .px(PAGE_MARGIN)
                .py(CARD_PADDING)
                .child(theme.glyph(Glyph::FavoriteFilled, HEART_SIZE, Ink::Liked))
                .child(words),
        );
    let label = count.map_or_else(
        || "Favorites".to_owned(),
        |count| format!("Favorites, {count}"),
    );
    let card = theme
        .pressable(card, Availability::Ready, |state: &mut State, _| {
            state.open_favorites();
        })
        .press_scale(PRESSED_SCALE)
        .key("favorites")
        .label(label);
    row().w_full().px(PAGE_MARGIN).child(card)
}

fn playlist_row(look: &Look, playlist: &PlaylistSummary) -> El {
    let theme = &look.theme;
    let key = format!("menu of playlist {}", playlist.id);
    let (opened, asked, dotted) = (
        playlist.id.clone(),
        playlist.id.clone(),
        playlist.id.clone(),
    );
    let anchor = key.clone();
    let dots = IconButton::new(
        Glyph::MoreVert,
        &format!("Actions for playlist {}", playlist.name),
    )
    .glyph_size(22.0)
    .ink(Ink::TextSecondary)
    .show(theme, move |state: &mut State, _| {
        state.open_playlist_menu(&dotted, Place::Beside(anchor.clone()));
    })
    .key(key)
    .focusable(false);
    let count = song_count(playlist.track_count);
    let line = row()
        .w_full()
        .h(ROW_HEIGHT)
        .items_center()
        .gap(ROW_GAP)
        .pl(PAGE_MARGIN)
        .pr(END_PADDING)
        .child(theme.record_disc(ROW_RECORD, None))
        .child(
            col()
                .grow(1.0)
                .shrink()
                .min_w(0.0)
                .child(theme.words(&playlist.name, Lettering::Name, Ink::Text))
                .child(theme.words(count.clone(), Lettering::Small, Ink::TextSecondary)),
        )
        .child(dots);
    theme
        .pressable(line, Availability::Ready, move |state: &mut State, _| {
            state.open_playlist(&opened);
        })
        .press_scale(PRESSED_SCALE)
        .label(format!("{}, {count}", playlist.name))
        .on_secondary_press(move |state: &mut State, press: PointerPress, _| {
            let place = Place::AtPointer {
                x: press.x,
                y: press.y,
            };
            state.open_playlist_menu(&asked, place);
        })
}

fn instead_of_rows(state: &State, look: &Look) -> El {
    let theme = &look.theme;
    if state.sources.active_kind() == Some(SourceKind::Local) {
        let words = "Playlists live on your server. Choose Jellyfin or Subsonic in Settings to \
                     see them.";
        let words = theme.paragraph(words, Lettering::Default, Ink::TextSecondary);
        return el().w_full().px(PAGE_MARGIN).child(words);
    }
    match state.collections.loading() {
        Loading::Failed(_) => col()
            .w_full()
            .items_center()
            .child(theme.list_message(
                "Can’t load your playlists",
                "Check that your server is on and this computer is connected.",
            ))
            .child(
                Button::new("Try again")
                    .look(ButtonLook::Quiet)
                    .size(ButtonSize::Medium)
                    .show(theme, |state: &mut State, _| state.load_collections()),
            ),
        Loading::First | Loading::More => el()
            .w_full()
            .h(MESSAGE_HEIGHT)
            .clip_rounded(0.0)
            .child(theme.loading_rows()),
        Loading::Idle => first_playlist_row(look),
    }
}

fn first_playlist_row(look: &Look) -> El {
    let theme = &look.theme;
    let outline = el()
        .size(ROW_RECORD, ROW_RECORD)
        .radius(ROW_RECORD / 2.0)
        .border(OUTLINE_WIDTH, theme.color(Ink::Track))
        .border_dash(DASH, DASH)
        .center()
        .child(theme.glyph(Glyph::Add, 26.0, Ink::Selected));
    let title = "Make your first playlist";
    let hint = "Then add songs from any song’s menu.";
    let line = row()
        .w_full()
        .h(ROW_HEIGHT)
        .items_center()
        .gap(ROW_GAP)
        .px(PAGE_MARGIN)
        .child(outline)
        .child(
            col()
                .child(theme.words(title, Lettering::Name, Ink::Text))
                .child(theme.words(hint, Lettering::Small, Ink::TextSecondary)),
        );
    theme
        .pressable(line, Availability::Ready, |state: &mut State, tx| {
            state.ask_new_playlist(tx);
        })
        .press_scale(PRESSED_SCALE)
        .label(title)
}
