//! The albums, artists, playlists and favorites that are open, in any tab.

use super::lines::Section;
use super::opened_page::{
    Arrangement, Contents, Music, OpenedPage, load, origin_of, route_of, source_kind,
};
use crate::music::{SourceError, Track};
use crate::player::QueueOrigin;
use crate::shell::route::Route;
use crate::state::State;
use crate::state::paged_list::Restart;

#[derive(Debug, Default)]
pub struct OpenedPages(Vec<OpenedPage>);

impl OpenedPages {
    pub fn page(&self, route: &Route) -> Option<&OpenedPage> {
        self.0.iter().find(|page| page.route == *route)
    }

    fn page_mut(&mut self, route: &Route) -> Option<&mut OpenedPage> {
        self.0.iter_mut().find(|page| page.route == *route)
    }

    pub fn key(&self, route: &Route) -> &str {
        self.page(route).map_or("", |page| &page.key)
    }

    pub fn songs(&self, origin: &QueueOrigin) -> &[Track] {
        let page = self.0.iter().find(|page| page.origin == *origin);
        page.map_or(&[], |page| &page.shown)
    }
}

impl State {
    fn arrangement(&self) -> Arrangement {
        Arrangement {
            query: self.library.search.query().to_owned(),
            sort: self.preferences.sort_online,
        }
    }

    /// Loads a page that has just opened. One that is open elsewhere too is there already.
    pub(super) fn load_opened(&mut self, route: Route) {
        if self.library.opened.page(&route).is_none() {
            self.library.opened.0.push(OpenedPage::new(route.clone()));
            self.reload_opened(route);
        }
    }

    /// Loads a page again. What it shows stays until the answer comes.
    fn reload_opened(&mut self, route: Route) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let asked = route.clone();
        self.ask(
            move || load(&*source, &asked),
            move |state, loaded, _| state.finish_opened(&route, loaded),
        );
    }

    pub(super) fn finish_opened(&mut self, route: &Route, loaded: Result<Music, SourceError>) {
        let arrangement = self.arrangement();
        let Some(page) = self.library.opened.page_mut(route) else {
            return;
        };
        page.contents = match loaded {
            Ok(music) => Contents::Ready(music),
            Err(error) => {
                log::warn!("a page did not load: {error}");
                Contents::Failed
            }
        };
        page.arrange(&arrangement);
        self.register_songs(&origin_of(route));
    }

    /// "Try again" on a page that did not load.
    pub fn retry_opened(&mut self, route: &Route) {
        if let Some(page) = self.library.opened.page_mut(route) {
            page.contents = Contents::Loading;
            page.arrange(&Arrangement::default());
            self.reload_opened(route.clone());
        }
    }

    /// Shows all of a section that was cut short.
    pub fn show_all(&mut self, route: &Route, section: Section) {
        if let Some(page) = self.library.opened.page_mut(route) {
            page.expanded.push(section);
            page.arrange(&Arrangement::default());
        }
    }

    /// Forgets pages that are no longer open in any tab.
    pub(super) fn close_left_pages(&mut self) {
        let open: Vec<Route> = self.navigation.routes().cloned().collect();
        let pages = std::mem::take(&mut self.library.opened.0);
        let (kept, left): (Vec<_>, Vec<_>) = pages
            .into_iter()
            .partition(|page| open.contains(&page.route));
        self.library.opened.0 = kept;
        for page in left {
            self.library.visits.forget(&page.key);
            self.play(|player, _| player.release_queue(&page.origin));
        }
    }

    /// Follows the open source: its songs load again, and pages of another source close.
    pub fn reload_pages(&mut self, restart: Restart) {
        let active = self.sources.active_kind();
        self.navigate(|navigation| {
            navigation.keep_pages(|route| Some(source_kind(route)) == active);
        });
        self.reload_home(restart);
        let routes: Vec<Route> = self.navigation.routes().cloned().collect();
        for route in routes {
            self.reload_opened(route);
        }
    }

    /// Searches and sorts the open playlists and favorites again.
    pub(super) fn arrange_collections(&mut self) {
        let arrangement = self.arrangement();
        let mut origins = Vec::new();
        for page in &mut self.library.opened.0 {
            let is_collection = matches!(page.route, Route::Playlist(_) | Route::Favorites(_));
            if is_collection && page.music().is_some() {
                page.arrange(&arrangement);
                origins.push(page.origin.clone());
            }
        }
        for origin in origins {
            self.register_songs(&origin);
        }
    }

    /// Loads the songs that played when the app was closed, if their page is not one of the
    /// lists that load by themselves.
    pub fn restore_queue(&mut self) {
        let session = self.preferences.playback_session.as_ref();
        let route = session.and_then(|session| route_of(&session.origin));
        let route = route.filter(|route| Some(source_kind(route)) == self.sources.active_kind());
        let (Some(route), Some(source)) = (route, self.sources.active()) else {
            return;
        };
        let origin = origin_of(&route);
        self.ask(
            move || load(&*source, &route),
            move |state, loaded, _| match loaded {
                Ok(music) => state.register_unopened(&origin, music.tracks),
                Err(error) => log::warn!("the last queue did not load: {error}"),
            },
        );
    }

    /// Offers songs to the session that waits for them, and forgets them when none does.
    fn register_unopened(&mut self, origin: &QueueOrigin, songs: Vec<Track>) {
        self.register_queue(origin.clone(), songs);
        if self.library.opened.songs(origin).is_empty() {
            self.play(|player, _| player.release_queue(origin));
        }
    }

    fn change_collection(&mut self, origin: &QueueOrigin, change: impl FnOnce(&mut Vec<Track>)) {
        let arrangement = self.arrangement();
        let mut pages = self.library.opened.0.iter_mut();
        let Some(page) = pages.find(|page| page.origin == *origin) else {
            return;
        };
        if let Contents::Ready(music) = &mut page.contents {
            change(&mut music.tracks);
            page.arrange(&arrangement);
            self.register_songs(origin);
        }
    }

    /// Keeps the favorites page in step with a heart that was pressed anywhere.
    pub fn change_favorites_page(&mut self, track: &Track, is_favorite: bool) {
        let Some(source) = self.sources.active_kind() else {
            return;
        };
        self.change_collection(&QueueOrigin::Favorites(source), |tracks| {
            tracks.retain(|song| song.id != track.id);
            tracks.extend(is_favorite.then(|| track.clone()));
        });
    }

    /// Takes a song that was removed from a playlist off its page.
    pub fn drop_from_page(&mut self, origin: &QueueOrigin, track: &Track) {
        self.change_collection(origin, |tracks| tracks.retain(|song| song != track));
    }

    /// Shows a song that was added to a playlist on its page.
    pub fn reload_playlist_page(&mut self, playlist_id: &str) {
        let routes = self.navigation.routes();
        let route = routes
            .filter(|route| matches!(route, Route::Playlist(target) if target.id == playlist_id))
            .last()
            .cloned();
        if let Some(route) = route {
            self.reload_opened(route);
        }
    }
}

#[cfg(test)]
mod tests;
