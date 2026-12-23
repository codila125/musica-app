use std::fs;
use std::path::Path;

use super::*;
use crate::music::{MusicSource, SortDirection, SortSelection, SourceError, TrackPage, TrackSort};
use crate::platform::paths::{TestFolder, file_path};
use crate::platform::tags::FileTags;
use crate::platform::tags::testing::write_song;

fn tags(title: &str, artist: &str, album: &str) -> FileTags {
    let text = |value: &str| (!value.is_empty()).then(|| value.to_owned());
    FileTags {
        title: text(title),
        artist: text(artist),
        album: text(album),
        duration_ms: 30_000,
        ..FileTags::default()
    }
}

struct Setup {
    folder: TestFolder,
    library: LocalLibrary,
}

impl Setup {
    /// A scanned library of the given files.
    fn new(songs: &[(&str, FileTags)]) -> Self {
        let folder = TestFolder::new();
        for (name, tags) in songs {
            write_song(&folder.path().join("music").join(name), tags, None);
        }
        let library = LocalLibrary::open(&Paths::under(folder.path()));
        let setup = Self { folder, library };
        setup.scan();
        setup
    }

    fn scan(&self) -> ScanReport {
        let music = self.folder.path().join("music");
        self.library.scan(&[music]).expect("saved")
    }

    fn path(&self, name: &str) -> PathBuf {
        self.folder.path().join("music").join(name)
    }

    fn titles(&self, query: &str) -> Vec<String> {
        titles(&self.library, &page(query))
    }
}

fn page(query: &str) -> TrackPage {
    TrackPage {
        offset: 0,
        limit: 50,
        query: query.to_owned(),
        sort: SortSelection::default(),
    }
}

fn titles(library: &LocalLibrary, page: &TrackPage) -> Vec<String> {
    library
        .tracks(page)
        .expect("listed")
        .into_iter()
        .map(|track| track.title)
        .collect()
}

fn three_songs() -> Setup {
    Setup::new(&[
        ("a/01.wav", tags("Midnight City", "M83", "Hurry Up")),
        ("a/02.wav", tags("Wait", "M83", "Hurry Up")),
        ("b/blue.wav", tags("", "Midnight Oil", "")),
    ])
}

#[test]
fn lists_tagged_songs_and_names_untagged_ones_after_their_file() {
    // Given three songs, one without a title
    let setup = three_songs();

    // When everything is listed
    let listed = setup.titles("");

    // Then each has a title, in order
    assert_eq!(listed, ["blue", "Midnight City", "Wait"]);
    let track = &setup.library.tracks(&page("wait")).expect("listed")[0];
    assert_eq!(track.format.as_deref(), Some("WAV"));
    assert_eq!(file_path(&track.uri), Some(setup.path("a/02.wav")));
}

#[test]
fn leaves_out_short_sounds_and_other_files() {
    // Given a ringtone, a hidden file, a text file and a broken one
    let short = FileTags {
        duration_ms: 19_000,
        ..tags("Ping", "", "")
    };
    let setup = Setup::new(&[("ping.wav", short), (".hidden.wav", tags("No", "", ""))]);
    fs::write(setup.path("notes.txt"), "text").expect("written");
    fs::write(setup.path("broken.mp3"), "text").expect("written");

    // When the folder is scanned again
    let report = setup.scan();

    // Then nothing is listed and only the broken song is reported
    assert_eq!(setup.titles("").len(), 0);
    assert_eq!((report.read, report.failed), (0, 1));
}

#[test]
fn finds_songs_by_title_artist_album_or_file_name() {
    // Given a few songs
    let setup = three_songs();

    // When they are searched
    let found = (
        setup.titles(" MIDNIGHT "),
        setup.titles("hurry"),
        setup.titles("02.wav"),
    );

    // Then each field is looked in
    assert_eq!(found.0, ["blue", "Midnight City"]);
    assert_eq!(found.1, ["Midnight City", "Wait"]);
    assert_eq!(found.2, ["Wait"]);
}

#[test]
fn pages_and_reverses_the_listing() {
    // Given a few songs
    let setup = three_songs();
    let sort = SortSelection {
        sort: TrackSort::Alphabetical,
        direction: SortDirection::Descending,
    };

    // When the second page of one is asked for
    let second = titles(
        &setup.library,
        &TrackPage {
            offset: 1,
            limit: 1,
            sort,
            ..page("")
        },
    );
    let past_the_end = titles(
        &setup.library,
        &TrackPage {
            offset: 3,
            ..page("")
        },
    );

    // Then it holds the middle song, and past the end is empty
    assert_eq!(second, ["Midnight City"]);
    assert_eq!(past_the_end.len(), 0);
}

#[test]
fn reads_only_new_and_changed_files_again() {
    // Given a scanned library that is reopened
    let setup = three_songs();
    let id = setup.library.tracks(&page("wait")).expect("listed")[0]
        .id
        .clone();
    let reopened = LocalLibrary::open(&Paths::under(setup.folder.path()));
    assert_eq!(titles(&reopened, &page("")).len(), 3);

    // When one file changes, one goes and one arrives
    write_song(&setup.path("a/02.wav"), &tags("Waiting", "M83", ""), None);
    fs::remove_file(setup.path("a/01.wav")).expect("removed");
    write_song(&setup.path("c.wav"), &tags("New", "", ""), None);
    let report = setup.scan();

    // Then only those are touched and ids stay
    assert_eq!((report.read, report.removed), (2, 1));
    assert_eq!(setup.titles(""), ["blue", "New", "Waiting"]);
    assert_eq!(
        setup.library.tracks(&page("waiting")).expect("listed")[0].id,
        id
    );
}

#[test]
fn keeps_songs_of_a_folder_that_cannot_be_opened() {
    // Given a scanned folder that then disappears, as an unplugged drive does
    let setup = three_songs();
    fs::remove_dir_all(setup.path("")).expect("removed");

    // When it is scanned, and then taken off the list
    let away = setup.scan();
    let kept = setup.titles("").len();
    let removed = setup.library.scan(&[]).expect("saved");

    // Then its songs stay until the folder is removed
    assert_eq!((away.unreadable_folders, kept), (1, 3));
    assert_eq!(removed.removed, 3);
}

#[cfg(unix)]
#[test]
fn does_not_loop_through_a_link_to_a_parent() {
    // Given a folder that links back to itself
    let setup = three_songs();
    std::os::unix::fs::symlink(setup.path(""), setup.path("again")).expect("linked");

    // When it is scanned
    setup.scan();

    // Then each song is listed once
    assert_eq!(setup.titles("").len(), 3);
}

#[test]
fn groups_albums_and_artists_from_tags() {
    // Given an album and a compilation in one folder
    let setup = Setup::new(&[
        ("a/1.wav", tags("One", "M83", "Hurry Up")),
        ("a/2.wav", tags("Two", "M83", "Hurry Up")),
        ("v/1.wav", tags("Three", "Ana", "Mix")),
        ("v/2.wav", tags("Four", "Bo", "Mix")),
    ]);

    // When albums and artists are listed
    let albums = setup.library.albums(&page("")).expect("listed");
    let artists = setup.library.artists(&page("")).expect("listed");

    // Then songs are grouped and a mix has various artists
    let names: Vec<(&str, Option<&str>)> = albums
        .iter()
        .map(|album| (album.name.as_str(), album.artist.as_deref()))
        .collect();
    assert_eq!(
        names,
        [("Hurry Up", Some("M83")), ("Mix", Some("Various Artists"))]
    );
    let artist_names: Vec<&str> = artists.iter().map(|artist| artist.name.as_str()).collect();
    assert_eq!(artist_names, ["Ana", "Bo", "M83"]);
}

#[test]
fn opens_an_album_in_track_order_and_an_artist_with_albums() {
    // Given an album whose titles are not in track order
    let numbered = |title: &str, number| FileTags {
        track_number: Some(number),
        ..tags(title, "M83", "Hurry Up")
    };
    let setup = Setup::new(&[("1.wav", numbered("Zed", 1)), ("2.wav", numbered("Ay", 2))]);
    let album = setup.library.albums(&page("")).expect("listed").remove(0);
    let artist = setup.library.artists(&page("")).expect("listed").remove(0);

    // When both are opened
    let tracks = setup.library.album_tracks(&album.id).expect("listed");
    let detail = setup.library.artist_detail(&artist.id).expect("listed");

    // Then the album keeps its order and the artist has it all
    assert_eq!(tracks[0].title, "Zed");
    assert_eq!((detail.albums.len(), detail.tracks.len()), (1, 2));
}

#[test]
fn shows_the_embedded_cover() {
    // Given a song with a cover picture
    let with_cover = FileTags {
        cover: Some(b"picture".to_vec()),
        ..tags("One", "", "")
    };
    let setup = Setup::new(&[("1.wav", with_cover)]);

    // When it is listed
    let track = setup.library.tracks(&page("")).expect("listed").remove(0);

    // Then its artwork is a file holding that picture
    let cover = track
        .artwork_url
        .as_deref()
        .and_then(file_path)
        .expect("set");
    assert_eq!(fs::read(cover).expect("readable"), b"picture");
}

#[test]
fn remembers_liked_songs_on_this_computer() {
    // Given two songs liked, one of them twice
    let setup = three_songs();
    let listed = setup.library.tracks(&page("")).expect("listed");
    let (first, second) = (&listed[0].id, &listed[1].id);
    for id in [second, first, first] {
        setup.library.set_favorite(id, true).expect("saved");
    }

    // When one is unliked and the library reopened
    setup.library.set_favorite(second, false).expect("saved");
    let reopened = LocalLibrary::open(&Paths::under(setup.folder.path()));

    // Then the other remains, once
    assert_eq!(reopened.favorite_ids(), Ok(vec![first.clone()]));
    assert_eq!(reopened.favorite_tracks().expect("listed").len(), 1);
}

#[test]
fn gives_random_songs_without_repeats() {
    // Given three songs
    let setup = three_songs();

    // When more are asked for than there are
    let mut ids: Vec<String> = setup
        .library
        .random_tracks(10)
        .expect("listed")
        .into_iter()
        .map(|track| track.id)
        .collect();
    ids.sort();
    ids.dedup();

    // Then each comes once
    assert_eq!(ids.len(), 3);
}

#[test]
fn has_no_playlists_and_reads_lyrics_from_the_file() {
    // Given a song with words inside
    let setup = Setup::new(&[]);
    let path: &Path = &setup.path("words.wav");
    write_song(path, &tags("Words", "", ""), Some("Line"));
    setup.scan();
    let track = setup.library.tracks(&page("")).expect("listed").remove(0);

    // When playlists and lyrics are asked for
    let playlists = setup.library.playlists();
    let lyrics = setup.library.lyrics(&track);

    // Then only the lyrics exist
    assert_eq!(playlists, Err(SourceError::Unsupported));
    assert_eq!(lyrics, Ok(Some("Line".to_owned())));
}

#[test]
fn reports_a_song_that_can_no_longer_be_read_as_gone() {
    // Given a library with a song
    let setup = Setup::new(&[("song.wav", tags("Song", "", ""))]);

    // When its file is damaged and the folder scanned again
    fs::write(setup.path("song.wav"), "damaged").expect("written");
    let report = setup.scan();

    // Then the pages know that they have to change
    assert_eq!((report.failed, report.removed), (1, 1));
    assert_eq!(setup.titles("").len(), 0);
}

#[test]
fn deletes_covers_that_no_song_has_any_more() {
    // Given an old cover and a new one, neither of them of a song in the library
    let setup = three_songs();
    let covers = Paths::under(setup.folder.path()).cache.join("covers");
    fs::create_dir_all(&covers).expect("created");
    let (old, new) = (covers.join("old"), covers.join("new"));
    fs::write(&new, "picture").expect("written");
    let file = fs::File::create(&old).expect("created");
    let two_days = std::time::Duration::from_hours(48);
    file.set_modified(std::time::SystemTime::now() - two_days)
        .expect("set");

    // When the folders are scanned
    setup.scan();

    // Then only the old one is gone
    assert!(!old.exists());
    assert!(new.exists());
}
