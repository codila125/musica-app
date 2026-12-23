//! Home: every song, album and artist of the open music source.

mod album_tiles;
mod artist_rows;
mod song_grid;
mod texts;
mod view;
mod view_words;

pub use song_grid::song_grid;
pub use view::show;

use crate::library::search::Searched;
use crate::music::{
    AlbumSummary, ArtistSummary, MusicSource, SortSelection, SourceError, SourceKind, Track,
    TrackPage,
};
use crate::player::QueueOrigin;
use crate::preferences::LibraryView;
use crate::state::State;
use crate::state::paged_list::{ListIn, Loading, PAGE_SIZE, PageLoad, PagedList, Restart};

/// How many entries before the end the next ones are asked for.
const LOAD_AHEAD: usize = 16;

/// The lists Home shows one of at a time. Songs load whichever it is, so they can be played.
#[derive(Debug, Default)]
pub struct Home {
    pub songs: PagedList<Track>,
    pub albums: PagedList<AlbumSummary>,
    pub artists: PagedList<ArtistSummary>,
}

impl Home {
    pub fn songs(&self) -> &[Track] {
        self.songs.items()
    }

    /// Whether the songs that are loaded are only some of those there are.
    pub const fn has_more_songs(&self) -> bool {
        self.songs.has_more()
    }
}

pub const fn list_key(view: LibraryView) -> &'static str {
    match view {
        LibraryView::Tracks => "songs at home",
        LibraryView::Albums => "albums at home",
        LibraryView::Artists => "artists at home",
    }
}

/// Subsonic servers have no order to ask for.
const fn can_sort(source: SourceKind) -> bool {
    !matches!(source, SourceKind::Subsonic)
}

type Ask<T> = fn(&dyn MusicSource, &TrackPage) -> Result<Vec<T>, SourceError>;

/// One of Home's lists and how the source is asked for it.
struct Shelf<T> {
    list: ListIn<T>,
    ask: Ask<T>,
    then: fn(&mut State),
}

const SONGS: Shelf<Track> = Shelf {
    list: |state| Some(&mut state.home.songs),
    ask: |source, page| source.tracks(page),
    then: State::register_home_songs,
};

const ALBUMS: Shelf<AlbumSummary> = Shelf {
    list: |state| Some(&mut state.home.albums),
    ask: |source, page| source.albums(&by_name(page)),
    then: |_| {},
};

const ARTISTS: Shelf<ArtistSummary> = Shelf {
    list: |state| Some(&mut state.home.artists),
    ask: |source, page| source.artists(&by_name(page)),
    then: |_| {},
};

/// The listener's order is for songs; albums and artists go by name.
fn by_name(page: &TrackPage) -> TrackPage {
    TrackPage {
        sort: SortSelection::default(),
        ..page.clone()
    }
}

/// Which page of a list to load.
#[derive(Clone, Copy)]
enum Part {
    First(Restart),
    Next,
}

impl State {
    /// Loads what Home shows from the open source again.
    pub fn reload_home(&mut self, restart: Restart) {
        self.home.albums.clear();
        self.home.artists.clear();
        if self.sources.active().is_none() {
            self.home.songs.clear();
            return;
        }
        self.load_part(&SONGS, Part::First(restart));
        self.load_view(Part::First(Restart::Clearing));
    }

    /// Searches every view; the ones off screen load once they are shown.
    pub fn search_home(&mut self) {
        self.reload_home(Restart::Keeping);
    }

    pub fn reload_home_songs(&mut self) {
        self.load_part(&SONGS, Part::First(Restart::Clearing));
    }

    /// Songs load whichever view is open, so only the others are left to it.
    fn load_view(&mut self, part: Part) {
        match self.preferences.library_view {
            LibraryView::Tracks => {}
            LibraryView::Albums => self.load_part(&ALBUMS, part),
            LibraryView::Artists => self.load_part(&ARTISTS, part),
        }
    }

    fn load_part<T: Send + 'static>(&mut self, source_list: &Shelf<T>, part: Part) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let mut wanted = TrackPage {
            offset: 0,
            limit: PAGE_SIZE,
            query: self.library.search.query_of(&Searched::Home).to_owned(),
            sort: self.preferences.sort_online,
        };
        let ask = source_list.ask;
        let load = PageLoad {
            list: source_list.list,
            load: move |offset| {
                wanted.offset = offset;
                ask(&*source, &wanted)
            },
            then: source_list.then,
        };
        match part {
            Part::First(restart) => self.load_first(restart, load),
            Part::Next => self.load_more(load),
        }
    }

    fn register_home_songs(&mut self) {
        if let Some(source) = self.sources.active_kind() {
            self.register_songs(&QueueOrigin::Songs(source));
        }
    }

    pub fn select_view(&mut self, view: LibraryView) {
        self.prefer(|preferences| preferences.library_view = view);
        let is_unloaded = match view {
            LibraryView::Tracks => false,
            LibraryView::Albums => self.home.albums.is_empty(),
            LibraryView::Artists => self.home.artists.is_empty(),
        };
        if is_unloaded {
            self.load_view(Part::First(Restart::Clearing));
        }
    }

    /// Whether there is nothing in the list on screen, for whatever reason.
    pub fn is_home_bare(&self) -> bool {
        match self.preferences.library_view {
            LibraryView::Tracks => self.home.songs.items().is_empty(),
            LibraryView::Albums => self.home.albums.items().is_empty(),
            LibraryView::Artists => self.home.artists.items().is_empty(),
        }
    }

    /// How the list on screen is doing.
    pub const fn home_loading(&self) -> Loading {
        match self.preferences.library_view {
            LibraryView::Tracks => self.home.songs.loading(),
            LibraryView::Albums => self.home.albums.loading(),
            LibraryView::Artists => self.home.artists.loading(),
        }
    }

    /// Loads more of the list on screen when its end comes near. Returns whether it does.
    pub fn load_home_near_end(&mut self, last_seen: usize) -> bool {
        let (count, has_more) = match self.preferences.library_view {
            LibraryView::Tracks => (self.home.songs.items().len(), self.home.songs.has_more()),
            LibraryView::Albums => (self.home.albums.items().len(), self.home.albums.has_more()),
            LibraryView::Artists => (
                self.home.artists.items().len(),
                self.home.artists.has_more(),
            ),
        };
        let should_load =
            has_more && self.home_loading() == Loading::Idle && last_seen + LOAD_AHEAD >= count;
        if should_load {
            self.load_home_more();
        }
        should_load
    }

    fn load_home_more(&mut self) {
        if self.preferences.library_view == LibraryView::Tracks {
            self.load_part(&SONGS, Part::Next);
        } else {
            self.load_view(Part::Next);
        }
    }

    /// "Try again" on Home: the first page when nothing is there, else the one that failed.
    pub fn retry_home(&mut self) {
        self.covers.forget_missing();
        if self.is_home_bare() {
            self.load_collections();
            self.reload_home(Restart::Clearing);
            return;
        }
        self.home.songs.allow_retry();
        self.home.albums.allow_retry();
        self.home.artists.allow_retry();
        self.load_home_more();
    }
}

#[cfg(test)]
mod tests;
