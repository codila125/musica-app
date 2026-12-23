//! What can be done with a song: the menu behind its three dots and its right-click.

mod action;
mod view;

use rune::Tx;

pub use action::Action;
pub use view::overlay;

use crate::library::Destination;
use crate::library::song_queue::SongReference;
use crate::music::{SourceKind, Track};
use crate::player::QueueOrigin;
use crate::state::State;
use crate::state::saving::SaveStatus;
use crate::ui::overlay::Place;

/// What the menu shows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Step {
    Actions,
    /// The playlists to add the song to.
    Playlists,
    NewPlaylist,
}

#[derive(Debug)]
pub struct OpenMenu {
    song: SongReference,
    track: Track,
    place: Place,
    step: Step,
}

#[derive(Debug, Default)]
pub struct TrackMenu(Option<OpenMenu>);

impl TrackMenu {
    pub const fn is_open(&self) -> bool {
        self.0.is_some()
    }
}

impl State {
    pub fn open_track_menu(&mut self, song: &SongReference, place: Place) {
        let track = self.song(song).cloned();
        self.track_menu.0 = track.map(|track| OpenMenu {
            song: song.clone(),
            track,
            place,
            step: Step::Actions,
        });
    }

    pub fn close_track_menu(&mut self) {
        self.track_menu.0 = None;
    }

    const fn show_menu_step(&mut self, step: Step) {
        if let Some(menu) = &mut self.track_menu.0 {
            menu.step = step;
        }
    }

    /// Whether the open source is the one `track` came from.
    fn is_from_open_source(&self, track: &Track) -> bool {
        let source = self.source_of(track).map(|source| source.kind());
        source.is_some() && source == self.sources.active_kind()
    }

    /// What can be done with a song from here, in the order of the menu.
    pub fn song_actions(&self, song: &SongReference, track: &Track) -> Vec<Action> {
        let mut actions = Vec::new();
        let current = self.playback.player().current_track();
        if current.is_some_and(|current| current.id != track.id) {
            actions.extend([Action::PlayNext, Action::AddToQueue]);
        }
        let is_known = self.is_from_open_source(track);
        if is_known {
            if self.sources.active_kind() != Some(SourceKind::Local) {
                actions.push(Action::AddToPlaylist);
            }
            actions.push(if self.collections.is_favorite(track) {
                Action::RemoveFavorite
            } else {
                Action::AddFavorite
            });
        }
        let status = self.saving.status(track);
        match status {
            SaveStatus::NotSaved => actions.push(Action::Download),
            SaveStatus::Saving => actions.push(Action::CancelDownload),
            SaveStatus::NotNeeded | SaveStatus::Saved => {}
        }
        let is_on = |destination| {
            matches!(
                (&song.origin, destination),
                (QueueOrigin::Album { .. }, Destination::Album)
                    | (QueueOrigin::Artist { .. }, Destination::Artist)
            )
        };
        if is_known && track.album.is_some() && !is_on(Destination::Album) {
            actions.push(Action::OpenAlbum);
        }
        if is_known && track.artist.is_some() && !is_on(Destination::Artist) {
            actions.push(Action::OpenArtist);
        }
        if status == SaveStatus::Saved {
            actions.push(Action::RemoveDownload);
        }
        if matches!(song.origin, QueueOrigin::Playlist { .. }) && track.playlist_entry_id.is_some()
        {
            actions.push(Action::RemoveFromPlaylist);
        }
        actions
    }

    fn do_song_action(&mut self, action: Action) {
        if action == Action::AddToPlaylist {
            self.show_menu_step(Step::Playlists);
            return;
        }
        let Some(OpenMenu { song, track, .. }) = self.track_menu.0.take() else {
            return;
        };
        match action {
            Action::AddToPlaylist => {}
            Action::PlayNext => self.play(|player, _| player.play_next(&track)),
            Action::AddToQueue => self.play(|player, _| player.add_to_queue(&track)),
            Action::AddFavorite | Action::RemoveFavorite => self.toggle_favorite(&track),
            Action::Download => self.save_track(&track),
            Action::CancelDownload => self.cancel_saving(&track),
            Action::RemoveDownload => self.remove_saved(&track),
            Action::OpenAlbum => self.open_from_song(&track, Destination::Album),
            Action::OpenArtist => self.open_from_song(&track, Destination::Artist),
            Action::RemoveFromPlaylist => self.remove_song(song.origin, &track),
        }
    }

    fn remove_song(&mut self, origin: QueueOrigin, track: &Track) {
        let QueueOrigin::Playlist { id, .. } = &origin else {
            return;
        };
        let (id, removed) = (id.clone(), track.clone());
        let playlist = id.clone();
        self.remove_from_playlist(&id, track, move |state| {
            state.drop_from_page(&origin, &removed);
            // The songs behind it have moved up, and their places are how they are removed.
            state.reload_playlist_page(&playlist);
        });
    }

    fn add_song_to(&mut self, playlist_id: &str) {
        if let Some(menu) = self.track_menu.0.take() {
            self.add_to_playlist(playlist_id, &menu.track);
        }
    }

    fn name_new_playlist(&mut self, tx: &mut Tx) {
        self.playlists.form.start(tx);
        self.show_menu_step(Step::NewPlaylist);
    }
}

#[cfg(test)]
mod tests;
