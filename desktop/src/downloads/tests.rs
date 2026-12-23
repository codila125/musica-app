use std::fs;

use super::testing::{Setup, jellyfin_track, subsonic_track};
use super::*;
use crate::platform::fetch::testing::Answer;

fn make_track(id: &str) -> Track {
    Track {
        id: id.to_owned(),
        uri: format!("https://example.com/{id}.mp3"),
        title: id.to_owned(),
        duration_ms: 1,
        ..Track::default()
    }
}

fn audio() -> Answer {
    Answer::audio(b"sound")
}

const fn no_lyrics(_: &Track) -> Option<String> {
    None
}

fn cache(downloads: &Downloads, track: &Track) -> Result<PathBuf, DownloadError> {
    downloads.cache(track, &Control::new(&CancelToken::default()))
}

fn save(downloads: &Downloads, track: &Track) -> Result<PathBuf, DownloadError> {
    downloads.save(track, &Control::new(&CancelToken::default()), no_lyrics)
}

fn file_count(path: &Path) -> usize {
    fs::read_dir(path.parent().expect("in a folder"))
        .expect("listed")
        .count()
}

#[test]
fn fetches_a_cached_track_once() {
    // Given an uncached track
    let setup = Setup::new([audio()]);
    let track = make_track("one");

    // When it is cached twice
    let first = cache(&setup.downloads, &track);
    let second = cache(&setup.downloads, &track);

    // Then one transfer served both
    assert_eq!(first, second);
    assert_eq!(setup.fetch.urls().len(), 1);
    assert_eq!(setup.downloads.cache_stats().size_bytes, 5);
}

#[test]
fn never_counts_a_short_transfer_as_complete() {
    // Given a server that sends less than it promised
    let setup = Setup::new([Answer {
        length: Some(100),
        ..audio()
    }]);

    // When the track is cached
    let cached = cache(&setup.downloads, &make_track("one"));

    // Then nothing is left behind
    assert_eq!(cached, Err(DownloadError::Incomplete));
    assert_eq!(setup.downloads.local_file(&make_track("one")), None);
    assert_eq!(setup.downloads.cache_stats(), CacheStats::default());
}

#[test]
fn refuses_an_error_answer() {
    // Given a server that rejects, and one that answers success with an error message
    let setup = Setup::new([Answer::status(404), Answer::json("{}")]);

    // When two tracks are cached
    let rejected = cache(&setup.downloads, &make_track("one"));
    let message = cache(&setup.downloads, &make_track("two"));

    // Then neither is taken for audio
    assert_eq!(rejected, Err(DownloadError::Refused));
    assert_eq!(message, Err(DownloadError::Refused));
}

#[test]
fn never_starts_a_cancelled_transfer() {
    // Given a transfer cancelled before it began
    let setup = Setup::new([audio()]);
    let cancelled = CancelToken::default();
    cancelled.cancel();

    // When it runs
    let stopped = setup
        .downloads
        .cache(&make_track("one"), &Control::new(&cancelled));

    // Then nothing is asked of the server
    assert_eq!(stopped, Err(DownloadError::Cancelled));
    assert_eq!(setup.fetch.urls().len(), 0);
}

#[test]
fn saves_from_the_cache_without_another_transfer() {
    // Given a prefetched track
    let setup = Setup::new([audio()]);
    let track = make_track("one");
    cache(&setup.downloads, &track).expect("cached");

    // When it is saved and the cache cleared
    let saved = save(&setup.downloads, &track).expect("saved");
    setup.downloads.clear_cache();

    // Then an independent copy remains
    assert_eq!(setup.downloads.local_file(&track), Some(saved));
    assert_eq!(setup.fetch.urls().len(), 1);
    assert_eq!(setup.downloads.saved().len(), 1);
    assert_eq!(setup.downloads.saved_size_bytes(), 5);
}

#[test]
fn keeps_lyrics_and_cover_with_a_download() {
    // Given a track with a cover
    let setup = Setup::new([audio(), Answer::audio(b"picture")]);
    let track = Track {
        artwork_url: Some("https://example.com/cover".to_owned()),
        ..make_track("one")
    };
    let token = CancelToken::default();

    // When it is saved with words found for it
    setup
        .downloads
        .save(&track, &Control::new(&token), |_| Some("words".to_owned()))
        .expect("saved");

    // Then both are kept for offline listening
    assert_eq!(
        setup.relaunched().saved()[0].lyrics.as_deref(),
        Some("words")
    );
    let cover = setup.downloads.cover_file(&track).expect("saved");
    assert_eq!(fs::read(cover).expect("readable"), b"picture");
}

#[test]
fn updates_lyrics_without_a_new_timestamp_or_transfer() {
    // Given a track saved without lyrics
    let setup = Setup::new([audio()]);
    let track = make_track("one");
    save(&setup.downloads, &track).expect("saved");
    let first = setup.downloads.saved()[0].downloaded_at;

    // When it is saved again with lyrics
    let with_words = Track {
        lyrics: Some("words".to_owned()),
        ..track
    };
    save(&setup.downloads, &with_words).expect("saved");

    // Then only the record changed
    let saved = setup.downloads.saved();
    assert_eq!(saved[0].lyrics.as_deref(), Some("words"));
    assert_eq!(saved[0].downloaded_at, first);
    assert_eq!(setup.fetch.urls().len(), 1);
}

#[test]
fn keeps_logins_out_of_the_downloads_file_and_restores_them() {
    // Given songs from both kinds of server
    let setup = Setup::new([audio(), audio(), audio()]);
    save(&setup.downloads, &jellyfin_track()).expect("saved");
    save(&setup.downloads, &subsonic_track()).expect("saved");

    // When they are read after a relaunch
    let saved = setup.relaunched().saved();

    // Then the file holds no token and the addresses are whole again
    assert!(!setup.manifest_text().contains("secret"));
    assert_eq!(saved[0].uri, jellyfin_track().uri);
    assert_eq!(saved[1].uri, subsonic_track().uri);
}

#[test]
fn cleans_a_file_that_still_holds_a_login() {
    // Given a downloads file written with a token in it
    let setup = Setup::new([audio()]);
    save(&setup.downloads, &subsonic_track()).expect("saved");
    let path = Paths::under(setup.folder.path())
        .data
        .join("downloads.json");
    let leaked = serde_json::to_string(&[subsonic_track()]).expect("serialized");
    fs::write(path, leaked).expect("written");

    // When it is read
    let saved = setup.relaunched().saved();

    // Then the song is unchanged and the token is gone from the file
    assert_eq!(saved[0].uri, subsonic_track().uri);
    assert!(!setup.manifest_text().contains("secret"));
}

#[test]
fn removes_a_download_completely() {
    // Given a saved track
    let setup = Setup::new([audio()]);
    let track = make_track("one");
    let path = save(&setup.downloads, &track).expect("saved");

    // When it is removed
    setup.downloads.remove(&track).expect("removed");

    // Then neither audio nor record is left
    assert!(!path.exists());
    assert_eq!(setup.downloads.saved(), []);
    assert_eq!(setup.relaunched().saved().len(), 0);
}

#[test]
fn copies_a_local_file_into_offline_storage() {
    // Given a track that is a file on this computer
    let setup = Setup::new([]);
    let source = setup.folder.path().join("a song.mp3");
    fs::write(&source, "sound").expect("written");
    let track = Track {
        uri: file_uri(&source),
        ..make_track("local")
    };

    // When it is saved
    let saved = save(&setup.downloads, &track).expect("saved");

    // Then a copy exists and nothing was fetched
    assert_eq!(fs::read(&saved).expect("readable"), b"sound");
    assert_eq!(file_count(&saved), 1);
    assert_eq!(setup.fetch.urls().len(), 0);
}

#[test]
fn ignores_records_it_cannot_play() {
    // Given a downloads file with broken records
    let setup = Setup::new([audio()]);
    save(&setup.downloads, &make_track("one")).expect("saved");
    let path = Paths::under(setup.folder.path())
        .data
        .join("downloads.json");
    let broken = r#"[null,{},{"id":"one","uri":"u","title":"t","duration_ms":"long"}]"#;
    fs::write(path, broken).expect("written");

    // When the downloads are read
    let saved = setup.relaunched().saved();

    // Then none is listed
    assert_eq!(saved.len(), 0);
}

#[test]
fn keeps_the_playing_track_when_the_cache_is_cleared_or_full() {
    // Given two cached tracks, one of them playing
    let setup = Setup::new([audio(), audio()]);
    let playing = make_track("playing");
    cache(&setup.downloads, &playing).expect("cached");
    cache(&setup.downloads, &make_track("other")).expect("cached");
    setup.downloads.mark_active(Some(&playing));

    // When there is no room left and the cache is cleared
    setup.downloads.prune(&[], 0);
    setup.downloads.clear_cache();

    // Then only the playing one is left
    assert!(setup.downloads.local_file(&playing).is_some());
    assert_eq!(setup.downloads.cache_stats().track_count, 1);
}

#[test]
fn saves_a_cover_large_enough_for_the_full_player() {
    // Given a song whose cover is listed small
    let setup = Setup::new([audio(), Answer::audio(b"picture")]);

    // When it is saved
    save(&setup.downloads, &jellyfin_track()).expect("saved");

    // Then the large one is fetched
    let asked = setup.fetch.urls();
    assert!(asked[1].contains("fillHeight=960"), "{asked:?}");
}

#[test]
fn refuses_a_cover_that_never_ends() {
    // Given a server that sends far more than a picture
    let endless = Answer {
        length: None,
        ..Answer::audio(&vec![0; 17 * 1024 * 1024])
    };
    let setup = Setup::new([audio(), endless]);

    // When a song is saved with it
    save(&setup.downloads, &jellyfin_track()).expect("saved");

    // Then the song is there without it
    assert_eq!(setup.downloads.cover_file(&jellyfin_track()), None);
    assert_eq!(setup.downloads.saved().len(), 1);
}

#[test]
fn lists_a_song_before_its_lyrics_are_found() {
    // Given a song that is saved
    let setup = Setup::new([audio()]);
    let token = CancelToken::default();
    let mut listed = 0;

    // When the app would quit while lyrics are looked up
    setup
        .downloads
        .save(&make_track("one"), &Control::new(&token), |_| {
            listed = setup.relaunched().saved().len();
            None
        })
        .expect("saved");

    // Then the song is there after a relaunch
    assert_eq!(listed, 1);
}

#[test]
fn deletes_what_a_save_left_half_done() {
    // Given a saved song, and half of another from before the app was closed
    let setup = Setup::new([audio()]);
    let saved = save(&setup.downloads, &make_track("one")).expect("saved");
    let half = saved.with_file_name("two.flac.part");
    fs::write(&half, "half").expect("written");

    // When the app starts
    setup.relaunched().remove_unfinished();

    // Then only the whole one is left
    assert!(saved.exists());
    assert!(!half.exists());
}

#[test]
fn knows_a_saved_song_after_its_server_converted_it() {
    // Given a song saved as FLAC that its server now has as MP3
    let setup = Setup::new([audio()]);
    let as_saved = Track {
        format: Some("FLAC".to_owned()),
        ..make_track("one")
    };
    let path = save(&setup.downloads, &as_saved).expect("saved");
    let now = Track {
        format: Some("MP3".to_owned()),
        ..make_track("one")
    };
    let played = setup.downloads.local_file(&now);

    // When it is removed from the server's page
    setup.downloads.remove(&now).expect("removed");

    // Then it played from the copy until then, and the copy is gone
    assert_eq!(played.as_ref(), Some(&path));
    assert!(!path.exists());
}

#[test]
fn forgets_the_login_of_one_server() {
    // Given songs saved from two servers
    let setup = Setup::new([audio(), audio(), audio()]);
    save(&setup.downloads, &jellyfin_track()).expect("saved");
    save(&setup.downloads, &subsonic_track()).expect("saved");

    // When one server's login is forgotten
    setup
        .downloads
        .forget_logins(|track| track.uri.contains("jelly"))
        .expect("written");

    // Then its token is gone for good, and the other one stays
    for downloads in [&setup.downloads, &setup.relaunched()] {
        let saved = downloads.saved();
        assert!(!saved[0].uri.contains("jellyfin-secret"));
        assert_eq!(saved[1].uri, subsonic_track().uri);
    }
}
