//! Favorites and the playlists of the open server.

pub mod form;
mod list_view;
mod questions;

pub use list_view::show;
pub use questions::overlay;

use rune::Tx;

use crate::music::PlaylistSummary;
use crate::player::QueueOrigin;
use crate::shell::route::Route;
use crate::state::State;
use crate::state::paged_list::Loading;
use crate::ui::overlay::Place;
use form::PlaylistForm;

pub const LIST_KEY: &str = "playlists";

#[derive(Debug, Default)]
pub struct Playlists {
    open: Question,
    /// The name being typed for a new playlist, here or in a song's menu.
    pub form: PlaylistForm,
}

impl Playlists {
    pub const fn is_asking(&self) -> bool {
        !matches!(self.open, Question::Closed)
    }
}

/// What is open over the page.
#[derive(Debug, Default)]
enum Question {
    #[default]
    Closed,
    /// What can be done with a playlist.
    Menu(PlaylistSummary, Place),
    Creating,
    Deleting(PlaylistSummary, Deletion),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Deletion {
    Asked,
    Running,
    Failed,
}

impl State {
    fn ask_new_playlist(&mut self, tx: &mut Tx) {
        self.playlists.form.start(tx);
        self.playlists.open = Question::Creating;
    }

    fn close_playlist_question(&mut self) {
        self.playlists.open = Question::Closed;
    }

    fn open_playlist_menu(&mut self, playlist_id: &str, place: Place) {
        let mut playlists = self.collections.playlists().iter();
        if let Some(playlist) = playlists.find(|playlist| playlist.id == playlist_id) {
            self.playlists.open = Question::Menu(playlist.clone(), place);
        }
    }

    fn ask_to_delete(&mut self) {
        if let Question::Menu(playlist, _) = &self.playlists.open {
            self.playlists.open = Question::Deleting(playlist.clone(), Deletion::Asked);
        }
    }

    fn delete_asked_playlist(&mut self) {
        let Question::Deleting(playlist, deletion) = &mut self.playlists.open else {
            return;
        };
        *deletion = Deletion::Running;
        let id = playlist.id.clone();
        self.delete_playlist(&id.clone(), move |state, deleted, _| {
            state.finish_deletion(&id, deleted.is_ok());
        });
    }

    fn finish_deletion(&mut self, id: &str, is_deleted: bool) {
        if is_deleted {
            self.navigate(|navigation| {
                let is_it =
                    |route: &Route| matches!(route, Route::Playlist(target) if target.id == id);
                navigation.keep_pages(|route| !is_it(route));
            });
        }
        // The listener may be asking about another playlist by now.
        let Question::Deleting(playlist, deletion) = &mut self.playlists.open else {
            return;
        };
        if playlist.id != id {
            return;
        }
        if is_deleted {
            self.close_playlist_question();
        } else {
            *deletion = Deletion::Failed;
        }
    }

    fn open_playlist(&mut self, playlist_id: &str) {
        let mut playlists = self.collections.playlists().iter();
        let playlist = playlists.find(|playlist| playlist.id == playlist_id);
        let target = playlist.and_then(|playlist| self.target(&playlist.id, &playlist.name));
        if let Some(target) = target {
            self.open_page(Route::Playlist(target));
        }
    }

    fn open_favorites(&mut self) {
        if let Some(source) = self.sources.active_kind() {
            self.open_page(Route::Favorites(source));
        }
    }

    /// Whether `origin` lists a playlist that the server has deleted.
    pub fn is_playlist_gone(&self, origin: &QueueOrigin) -> bool {
        let is_known = self.collections.loading() == Loading::Idle;
        match origin {
            QueueOrigin::Playlist { id, .. } if is_known => {
                let mut playlists = self.collections.playlists().iter();
                !playlists.any(|playlist| playlist.id == *id)
            }
            _ => false,
        }
    }
}

#[cfg(test)]
mod tests;
