use super::*;
use crate::music::{
    AlbumSummary, ArtistDetail, ArtistSummary, PlaylistSummary, SourceKind, TrackPage,
};
use crate::platform::fetch::testing::{Answer, FakeFetch};
use crate::platform::paths::TestFolder;

/// A source that only knows about lyrics.
#[derive(Debug)]
struct LyricSource(Result<Option<String>, SourceError>);

impl MusicSource for LyricSource {
    fn kind(&self) -> SourceKind {
        SourceKind::Jellyfin
    }
    fn tracks(&self, _: &TrackPage) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn track(&self, _: &str) -> Result<Option<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn random_tracks(&self, _: usize) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn albums(&self, _: &TrackPage) -> Result<Vec<AlbumSummary>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn artists(&self, _: &TrackPage) -> Result<Vec<ArtistSummary>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn album_tracks(&self, _: &str) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn artist_detail(&self, _: &str) -> Result<ArtistDetail, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn playlists(&self) -> Result<Vec<PlaylistSummary>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn playlist_tracks(&self, _: &str) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn create_playlist(&self, _: &str) -> Result<String, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn delete_playlist(&self, _: &str) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }
    fn add_to_playlist(&self, _: &str, _: &str) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }
    fn remove_from_playlist(&self, _: &str, _: &Track) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }
    fn favorite_ids(&self) -> Result<Vec<String>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn favorite_tracks(&self) -> Result<Vec<Track>, SourceError> {
        Err(SourceError::Unsupported)
    }
    fn set_favorite(&self, _: &str, _: bool) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }
    fn lyrics(&self, _: &Track) -> Result<Option<String>, SourceError> {
        self.0.clone()
    }
    fn report_play(&self, _: &str, _: u64) -> Result<(), SourceError> {
        Err(SourceError::Unsupported)
    }
}

const MATCH: &str = r#"[{"trackName":"Song","duration":181,"plainLyrics":"Online"}]"#;
const NOTHING: LyricSource = LyricSource(Ok(None));

fn make_track() -> Track {
    Track {
        id: "1".to_owned(),
        uri: "https://example.com/1".to_owned(),
        title: "Song".to_owned(),
        duration_ms: 181_000,
        ..Track::default()
    }
}

struct Setup {
    folder: TestFolder,
    fetch: Arc<FakeFetch>,
}

impl Setup {
    fn new(answers: impl IntoIterator<Item = Answer>) -> Self {
        Self {
            folder: TestFolder::new(),
            fetch: Arc::new(FakeFetch::new(answers)),
        }
    }

    fn finder(&self) -> LyricsFinder {
        LyricsFinder::new(
            &Paths::under(self.folder.path()),
            Arc::<FakeFetch>::clone(&self.fetch),
        )
    }

    fn find(&self, source: &LyricSource, online: OnlineLyrics) -> Option<String> {
        self.finder().find(&make_track(), Some(source), online)
    }
}

#[test]
fn uses_the_words_the_track_carries() {
    // Given a track with lyrics of its own
    let setup = Setup::new([]);
    let track = Track {
        lyrics: Some(" Own ".to_owned()),
        ..make_track()
    };

    // When lyrics are looked up
    let lyrics = setup.finder().find(&track, None, OnlineLyrics::Allowed);

    // Then nothing else is asked
    assert_eq!(lyrics.as_deref(), Some("Own"));
    assert_eq!(setup.fetch.urls().len(), 0);
}

#[test]
fn asks_the_source_before_lrclib() {
    // Given a source with lyrics
    let setup = Setup::new([Answer::json(MATCH)]);
    let source = LyricSource(Ok(Some("Server".to_owned())));

    // When lyrics are looked up
    let lyrics = setup.find(&source, OnlineLyrics::Allowed);

    // Then LRCLIB is left alone
    assert_eq!(lyrics.as_deref(), Some("Server"));
    assert_eq!(setup.fetch.urls().len(), 0);
}

#[test]
fn falls_back_to_lrclib_and_keeps_the_answer() {
    // Given a source without lyrics and an LRCLIB match
    let setup = Setup::new([Answer::json(MATCH)]);

    // When the song is looked up twice, a relaunch apart
    let first = setup.find(&NOTHING, OnlineLyrics::Allowed);
    let second = setup.find(&NOTHING, OnlineLyrics::Allowed);

    // Then LRCLIB was asked once
    assert_eq!(
        (first.as_deref(), second.as_deref()),
        (Some("Online"), Some("Online"))
    );
    assert_eq!(setup.fetch.urls().len(), 1);
}

#[test]
fn sends_nothing_online_when_that_is_off() {
    // Given a listener who turned online lyrics off
    let setup = Setup::new([Answer::json(MATCH)]);

    // When the source has nothing
    let lyrics = setup.find(&NOTHING, OnlineLyrics::Off);

    // Then nothing is sent
    assert_eq!(lyrics, None);
    assert_eq!(setup.fetch.urls().len(), 0);
}

#[test]
fn asks_lrclib_once_it_is_allowed_after_a_miss_without_it() {
    // Given a miss recorded while online lyrics were off
    let setup = Setup::new([Answer::json(MATCH)]);
    setup.find(&NOTHING, OnlineLyrics::Off);

    // When they are turned on
    let lyrics = setup.find(&NOTHING, OnlineLyrics::Allowed);

    // Then LRCLIB is asked
    assert_eq!(lyrics.as_deref(), Some("Online"));
}

#[test]
fn remembers_that_there_are_none() {
    // Given nothing anywhere
    let setup = Setup::new([Answer::json("[]"), Answer::json(MATCH)]);

    // When the song is looked up twice
    setup.find(&NOTHING, OnlineLyrics::Allowed);
    let second = setup.find(&NOTHING, OnlineLyrics::Allowed);

    // Then the second time nothing is asked
    assert_eq!(second, None);
    assert_eq!(setup.fetch.urls().len(), 1);
}

#[test]
fn asks_again_after_a_failure() {
    // Given an LRCLIB that fails once
    let setup = Setup::new([Answer::status(500), Answer::json(MATCH)]);

    // When the song is looked up twice
    let first = setup.find(&NOTHING, OnlineLyrics::Allowed);
    let second = setup.find(&NOTHING, OnlineLyrics::Allowed);

    // Then the failure was not remembered
    assert_eq!((first, second.as_deref()), (None, Some("Online")));
}

#[test]
fn does_not_remember_a_miss_when_the_source_failed() {
    // Given a source that cannot answer
    let setup = Setup::new([]);
    setup.find(
        &LyricSource(Err(SourceError::Unreachable)),
        OnlineLyrics::Off,
    );

    // When it answers later
    let source = LyricSource(Ok(Some("Server".to_owned())));
    let lyrics = setup.find(&source, OnlineLyrics::Off);

    // Then its words are found
    assert_eq!(lyrics.as_deref(), Some("Server"));
}
