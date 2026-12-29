//! A whole app without a window, for tests: a silent engine, a fake network and a fake source.

use std::fmt;
use std::sync::{Arc, Mutex};

use rune::Tx;

use super::State;
use super::paged_list::Restart;
use super::services::Services;
use crate::executor::{Apply, Executor};
use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, PlaylistSummary, SourceError,
    SourceKind, Track, TrackPage,
};
use crate::platform::fetch::Fetch;
use crate::platform::fetch::testing::{Answer, FakeFetch};
use crate::platform::keychain::{Keychain, SecretStore};
use crate::platform::paths::{Paths, TestFolder};
use crate::player::test_support::{RecordingEngine, recording_engine};
use crate::servers::Connection;

/// The parts of a computer that outlive one run of the app.
#[derive(Clone)]
struct Computer {
    folder: Arc<TestFolder>,
    secrets: Arc<dyn SecretStore>,
    network: Arc<FakeFetch>,
}

pub struct Bench {
    pub state: State,
    pub engine: Arc<RecordingEngine>,
    computer: Computer,
    answers: Arc<Mutex<Vec<Apply>>>,
}

impl fmt::Debug for Bench {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.state.fmt(formatter)
    }
}

impl Bench {
    pub fn new() -> Self {
        Self::launch(Computer {
            folder: Arc::new(TestFolder::new()),
            secrets: Arc::new(Keychain::memory()),
            network: Arc::default(),
        })
    }

    /// An app with `source` open and its collections loaded. Its songs stream from `https://host`.
    pub fn with_source(source: FakeSource) -> Self {
        Self::new().open(source)
    }

    /// The app after it was closed and opened again, with `source` open.
    pub fn relaunch_with(self, source: FakeSource) -> Self {
        self.relaunch().open(source)
    }

    fn open(mut self, source: FakeSource) -> Self {
        let bench = &mut self;
        let connection = connection("jellyfin", "https://host");
        bench.state.sources.open(connection, Arc::new(source));
        bench.state.load_collections();
        bench.state.reload_pages(Restart::Clearing);
        bench.settle();
        self
    }

    /// The same computer after the app was closed and opened again.
    pub fn relaunch(mut self) -> Self {
        self.settle();
        Self::launch(self.computer)
    }

    fn launch(computer: Computer) -> Self {
        let paths = Paths::under(computer.folder.path());
        let network: Arc<dyn Fetch> = Arc::<FakeFetch>::clone(&computer.network);
        let services = Services::open(&paths, &network, Arc::clone(&computer.secrets));
        let answers = Arc::default();
        let (engine, shared) = recording_engine();
        let executor = Executor::Test(Arc::clone(&answers));
        Self {
            state: State::new(executor, services, shared),
            engine,
            computer,
            answers,
        }
    }

    /// Lets every answer from background work arrive, and the ones those ask for.
    pub fn settle(&mut self) {
        loop {
            let answers = std::mem::take(&mut *self.answers.lock().unwrap());
            if answers.is_empty() {
                return;
            }
            for apply in answers {
                apply(&mut self.state, &mut Tx::default());
            }
        }
    }

    /// The next download gets a song.
    pub fn serve_audio(&self) {
        self.serve(Answer::audio(b"a song"));
    }

    /// The next request gets `answer`.
    pub fn serve(&self, answer: Answer) {
        self.computer.network.answer_next(answer);
    }

    /// Every address asked for so far.
    pub fn requested(&self) -> Vec<String> {
        self.computer.network.urls()
    }
}

fn connection(kind: &str, server_url: &str) -> Connection {
    let text = format!(
        r#"{{"kind":"{kind}","server_url":"{server_url}","user_id":"u","device_id":"d",
            "username":"u","salt":"s","token":"t"}}"#
    );
    serde_json::from_str(&text).unwrap()
}

/// A login to a server that never answers: nothing listens on this port.
pub fn jellyfin() -> Connection {
    connection("jellyfin", "http://127.0.0.1:1")
}

pub fn subsonic() -> Connection {
    connection("subsonic", "http://127.0.0.1:1")
}

type Playlist = (PlaylistSummary, Vec<Track>);

/// A server kept in memory.
#[derive(Debug, Default)]
pub struct FakeSource {
    pub songs: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
    pub artists: Vec<ArtistSummary>,
    playlists: Mutex<Vec<Playlist>>,
    favorites: Mutex<Vec<String>>,
    failure: Option<SourceError>,
}

fn page_of<T: Clone>(items: &[T], page: &TrackPage, name: impl Fn(&T) -> &str) -> Vec<T> {
    items
        .iter()
        .filter(|item| name(item).contains(&page.query))
        .skip(page.offset)
        .take(page.limit)
        .cloned()
        .collect()
}

impl FakeSource {
    pub fn with_songs(songs: Vec<Track>) -> Self {
        Self {
            songs,
            ..Self::default()
        }
    }

    pub fn failing(failure: SourceError) -> Self {
        Self {
            failure: Some(failure),
            ..Self::default()
        }
    }

    pub fn with_playlist(self, id: &str, name: &str) -> Self {
        self.playlists.lock().unwrap().push((
            PlaylistSummary {
                id: id.to_owned(),
                name: name.to_owned(),
                track_count: 0,
            },
            Vec::new(),
        ));
        self
    }

    fn answer<T>(&self, answer: impl FnOnce() -> T) -> Result<T, SourceError> {
        self.failure.map_or_else(|| Ok(answer()), Err)
    }

    fn change(&self, id: &str, change: impl FnOnce(&mut Vec<Track>)) -> Result<(), SourceError> {
        self.answer(|| {
            let mut playlists = self.playlists.lock().unwrap();
            let found = playlists.iter_mut().find(|(summary, _)| summary.id == id);
            let (summary, tracks) = found.unwrap();
            change(tracks);
            summary.track_count = tracks.len();
        })
    }
}

impl MusicSource for FakeSource {
    fn kind(&self) -> SourceKind {
        SourceKind::Jellyfin
    }

    fn tracks(&self, page: &TrackPage) -> Result<Vec<Track>, SourceError> {
        self.answer(|| page_of(&self.songs, page, |song| &song.title))
    }

    fn track(&self, id: &str) -> Result<Option<Track>, SourceError> {
        self.answer(|| self.songs.iter().find(|song| song.id == id).cloned())
    }

    fn random_tracks(&self, count: usize) -> Result<Vec<Track>, SourceError> {
        self.answer(|| self.songs.iter().take(count).cloned().collect())
    }

    fn albums(&self, page: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        self.answer(|| page_of(&self.albums, page, |album| &album.name))
    }

    fn artists(&self, page: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        self.answer(|| page_of(&self.artists, page, |artist| &artist.name))
    }

    fn album_tracks(&self, _: &str) -> Result<Vec<Track>, SourceError> {
        self.answer(|| self.songs.clone())
    }

    fn artist_detail(&self, _: &str) -> Result<ArtistDetail, SourceError> {
        self.answer(|| ArtistDetail {
            albums: self.albums.clone(),
            tracks: self.songs.clone(),
        })
    }

    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        self.answer(|| {
            let playlists = self.playlists.lock().unwrap();
            playlists
                .iter()
                .map(|(summary, _)| summary.clone())
                .collect()
        })
    }

    fn playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, SourceError> {
        self.answer(|| {
            let playlists = self.playlists.lock().unwrap();
            let found = playlists
                .iter()
                .find(|(summary, _)| summary.id == playlist_id);
            found.map(|(_, tracks)| tracks.clone()).unwrap_or_default()
        })
    }

    fn create_playlist(&self, name: &str) -> Result<String, SourceError> {
        self.answer(|| {
            let mut playlists = self.playlists.lock().unwrap();
            let id = format!("playlist {}", playlists.len());
            let summary = PlaylistSummary {
                id: id.clone(),
                name: name.to_owned(),
                track_count: 0,
            };
            playlists.push((summary, Vec::new()));
            id
        })
    }

    fn delete_playlist(&self, playlist_id: &str) -> Result<(), SourceError> {
        self.answer(|| {
            let mut playlists = self.playlists.lock().unwrap();
            playlists.retain(|(summary, _)| summary.id != playlist_id);
        })
    }

    fn add_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), SourceError> {
        let song = self.songs.iter().find(|song| song.id == track_id);
        let song = song.cloned().unwrap_or_else(|| Track {
            id: track_id.to_owned(),
            ..Track::default()
        });
        self.change(playlist_id, |tracks| tracks.push(song))
    }

    fn remove_from_playlist(&self, playlist_id: &str, track: &Track) -> Result<(), SourceError> {
        self.change(playlist_id, |tracks| {
            tracks.retain(|song| song.id != track.id);
        })
    }

    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        self.answer(|| self.favorites.lock().unwrap().clone())
    }

    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        let favorites = self.favorite_ids()?;
        let songs = self.songs.iter();
        Ok(songs
            .filter(|song| favorites.contains(&song.id))
            .cloned()
            .collect())
    }

    fn set_favorite(&self, track_id: &str, is_favorite: bool) -> Result<(), SourceError> {
        self.answer(|| {
            let mut favorites = self.favorites.lock().unwrap();
            favorites.retain(|id| id != track_id);
            if is_favorite {
                favorites.push(track_id.to_owned());
            }
        })
    }

    fn lyrics(&self, _: &Track) -> Result<Option<String>, SourceError> {
        self.answer(|| None)
    }

    fn report_play(&self, _: &str, _: u64) -> Result<(), SourceError> {
        self.answer(|| ())
    }
}
