//! Musica for macOS and Linux: a music player for your own library.

mod crash_report;
mod downloads;
mod executor;
mod home;
mod intro;
mod launch;
mod library;
mod local_library;
mod lyrics;
mod music;
mod now_playing;
mod offline;
mod platform;
mod play_reports;
mod player;
mod playlists;
mod preferences;
mod servers;
mod settings;
mod shell;
mod sign_in;
mod sleep_timer;
mod sleep_timer_menu;
mod state;
mod system;
mod track_menu;
mod ui;

use rune::{App, AppSpec, Cursor, Cx, El, HelpLook, KeyEvent, Tx, el};

use crate::library::look::Look;
use crate::library::sorting::SortCard;
use crate::platform::paths::APPLICATION_ID;
use crate::shell::layout::{Dock, WindowClass};
use crate::shell::shortcuts::Shortcut;
use crate::shell::tabs::Tab;
use crate::shell::{Contents, Frame};
use crate::state::State;
use crate::ui::palette::{ColorScheme, Ink};
use crate::ui::theme::Theme;
use crate::ui::words::{FONT_FAMILY, FONTS, Lettering};

const WINDOW_SIZE: (f32, f32) = (1280.0, 820.0);
const SMALLEST_WINDOW: (f32, f32) = (720.0, 560.0);

fn view(state: &State, cx: &mut Cx<State>) -> El {
    state.covers.start_round();
    let theme = state.appearance.theme(cx);
    set_defaults(&theme, cx);
    let window = cx.window_size();
    let player = state.player_presence();
    #[cfg(debug_assertions)]
    let player = (state.gallery.as_ref()).map_or(player, ui::gallery::Gallery::player_presence);
    let dock = Dock::new(WindowClass::of_width(window.0), player);
    let look = Look {
        theme: theme.clone(),
        class: WindowClass::of_width(window.0),
        width: dock.page_width(window.0),
        bottom: dock.bottom,
        scale: cx.env().scale,
    };
    let mut contents = contents(state, &look, window);
    let dialog = state
        .sign_in_overlay(&theme)
        .or_else(|| state.settings_overlay(&theme))
        .or_else(|| state.crash_overlay(&theme));
    let veil = state
        .intro_overlay(&theme, window)
        .or_else(|| state.reveal_overlay(&theme, window));
    contents.overlay = stacked(stacked(contents.overlay, dialog), veil);
    let shell = theme.shell(
        (Frame { window, dock }, contents),
        &state.navigation,
        |state: &mut State, tab, _| state.select_tab(tab),
    );
    shell
        .on_window_focus(|state: &mut State, is_focused, _| {
            state.system.is_window_focused = is_focused;
        })
        .on_drop_files(|state: &mut State, files, tx| state.open_files(files, tx))
}

/// The look of what Rune draws by itself.
fn set_defaults(theme: &Theme, cx: &mut Cx<State>) {
    cx.foreground(theme.color(Ink::Text));
    cx.focus_ring(2.0, 2.0, theme.color(Ink::Accent));
    cx.press_cursor(Cursor::Pointer);
    // A button that was clicked does not keep Space from playing and pausing.
    cx.keyboard_focus_only();
    cx.help_look(
        HelpLook::system(theme.palette.scheme == ColorScheme::Dark)
            .fill(theme.color(Ink::BackgroundSelected))
            .ink(theme.color(Ink::Text))
            .font(Lettering::Caption.style())
            .radius(8.0)
            .padding(9.0, 5.0),
    );
}

/// Two things over the page, the second on top.
fn stacked(below: Option<El>, above: Option<El>) -> Option<El> {
    match (below, above) {
        (Some(below), Some(above)) => {
            let both = el().absolute(0.0, 0.0).w_full().h_full();
            Some(both.child(below).child(above))
        }
        (below, above) => above.or(below),
    }
}

fn contents(state: &State, look: &Look, window: (f32, f32)) -> Contents {
    let theme = &look.theme;
    #[cfg(debug_assertions)]
    if let Some(gallery) = &state.gallery {
        let exhibit = gallery.show(theme, look.width);
        return Contents {
            page: exhibit.page,
            player: exhibit.player,
            full_player: None,
            notice: exhibit.notice,
            overlay: exhibit.overlay,
        };
    }
    let playing = now_playing::Look {
        theme,
        window,
        scale: look.scale,
    };
    Contents {
        page: page(state, look),
        player: now_playing::docked(state, playing),
        full_player: now_playing::over_page(state, playing),
        // A notice leaves by itself, but the card stays until a song plays.
        notice: state
            .notices
            .show_card(theme, |state: &mut State| &mut state.notices)
            .or_else(|| now_playing::failure::docked_card(state, theme)),
        overlay: sleep_timer_menu::overlay(state, playing)
            .or_else(|| track_menu::overlay(state, look))
            .or_else(|| playlists::overlay(state, theme))
            .or_else(|| state.sort_overlay(theme)),
    }
}

fn page(state: &State, look: &Look) -> El {
    if let Some(route) = state.navigation.route() {
        return library::show_opened(state, look, route);
    }
    match state.navigation.tab() {
        Tab::Home => home::show(state, look),
        Tab::Offline => offline::show(state, look),
        Tab::Playlists => playlists::show(state, look),
        Tab::Settings => state.settings_page(
            &look.theme,
            settings::view::Layout {
                width: look.width,
                bottom: look.bottom,
                has_two_columns: look.class == WindowClass::Large,
            },
        ),
    }
}

/// Whether a dialog or a menu waits for an answer over the page.
fn is_asking(state: &State) -> bool {
    state.track_menu.is_open()
        || state.playlists.is_asking()
        || state.library.sort_card == SortCard::Open
        || state.settings.dialog.is_some()
        || state.sign_in.form.is_some()
        || state.crash_report.found.is_some()
}

fn handle_key(state: &mut State, event: &KeyEvent, tx: &mut Tx) -> bool {
    if state.press_player_key(event, tx) {
        return true;
    }
    match Shortcut::of(event) {
        // The page behind a question is not to change unseen.
        Some(Shortcut::OpenTab(_) | Shortcut::Search) if is_asking(state) => {}
        Some(Shortcut::OpenTab(tab)) => {
            state.close_player();
            state.select_tab(tab);
        }
        Some(Shortcut::Search) => {
            state.close_player();
            state.open_search(tx);
        }
        Some(Shortcut::Back) => return state.close_player() || state.go_back(),
        None => return false,
    }
    true
}

fn poll(state: &mut State, now: f64, tx: &mut Tx) -> bool {
    let has_searched = state.search_when_due(now, tx);
    let has_left = state.notices.leave_when_due(now);
    let has_settled = state.tick_settings(now, tx);
    let has_opened = state.intro.advance(now, tx);
    let has_played = state.follow_playback(now, tx);
    let has_lost_pictures = tx.window_visible() && state.has_lost_pictures();
    has_searched || has_left || has_settled || has_opened || has_played || has_lost_pictures
}

/// Everything there is to take pictures of.
#[cfg(debug_assertions)]
fn scenes() -> &'static [ui::gallery::Scene] {
    [
        ui::gallery::SCENES,
        library::demo::SCENES,
        now_playing::scenes::SCENES,
        settings::scenes::SCENES,
    ]
    .concat()
    .leak()
}

#[expect(
    clippy::print_stdout,
    reason = "the answer to `--version` belongs on the terminal"
)]
fn print_version() {
    println!("Musica {}", env!("CARGO_PKG_VERSION"));
}

fn main() {
    // Decides only what is printed.
    // nosemgrep: rust.lang.security.args.args
    if std::env::args().nth(1).as_deref() == Some("--version") {
        print_version();
        return;
    }
    // A second launch hands its files to the app that is open already.
    if !rune::is_headless() && !rune::single_instance(APPLICATION_ID) {
        return;
    }
    let saved_window = (!rune::is_headless()).then(launch::prepare).flatten();
    let spec = AppSpec {
        min_size: Some(SMALLEST_WINDOW),
        fonts: FONTS,
        families: (FONT_FAMILY, FONT_FAMILY),
        #[cfg(debug_assertions)]
        scenes: scenes(),
        poll: Some(poll),
        on_key: Some(handle_key),
        ..AppSpec::new("Musica", WINDOW_SIZE, launch::still, view)
    };
    let mut app = App::new(spec)
        .tab_visits_controls(true)
        .on_placement(|state: &mut State, now, tx| state.window_moved(now, tx));
    if let Some(window) = saved_window {
        app = app.window_placement(window);
    }
    let handle = app.handle();
    let app = if rune::is_headless() {
        app
    } else {
        let ready = handle.clone();
        app.init(move || launch::state(handle))
            .on_ready(move |_| {
                launch::connect_system_controls(&ready);
                launch::open_arguments(&ready);
            })
            .on_quit(|state, _| {
                state.save_session_now();
                musica_live_activity::end();
            })
            .on_open_files(State::open_files)
            .on_open_args(|state: &mut State, launch, tx| state.launched_again(&launch, tx))
            .on_spotlight_open(|state, id, _| state.open_from_spotlight(&id))
    };
    // macOS draws its window buttons over the record; Linux keeps its own window frame, and quits
    // with its window, as not every desktop has a tray to bring it back from.
    #[cfg(target_os = "macos")]
    let app = app
        .titlebar(rune::Titlebar::new(shell::layout::TITLE_STRIP))
        // Music plays on without a window, as Mac apps do; the Dock icon brings it back.
        .keep_running()
        .release_gpu_when_closed();
    app.run();
}
