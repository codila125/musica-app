use super::testing::write_song;
use super::*;
use crate::platform::paths::TestFolder;

fn full_tags() -> FileTags {
    FileTags {
        title: Some("Midnight City".to_owned()),
        artist: Some("M83".to_owned()),
        album: Some("Hurry Up".to_owned()),
        album_artist: Some("M83".to_owned()),
        year: Some(2011),
        disc_number: None,
        track_number: Some(2),
        duration_ms: 30_000,
        gain_db: Some(-6.5),
        cover: Some(b"picture".to_vec()),
    }
}

#[test]
fn reads_everything_a_tagged_file_says() {
    // Given a tagged song with a cover
    let folder = TestFolder::new();
    let path = folder.path().join("song.wav");
    write_song(&path, &full_tags(), None);

    // When its tags are read
    let tags = read_tags(&path).expect("readable");

    // Then they match
    assert_eq!(tags, full_tags());
}

#[test]
fn reads_the_lyrics_in_a_file() {
    // Given a song with words
    let folder = TestFolder::new();
    let path = folder.path().join("song.wav");
    write_song(&path, &full_tags(), Some("[00:01.00] Line"));

    // When the lyrics are read
    let lyrics = read_lyrics(&path).expect("readable");

    // Then they are returned as written
    assert_eq!(lyrics.as_deref(), Some("[00:01.00] Line"));
}

#[test]
fn rejects_a_file_that_is_not_audio() {
    // Given a text file with an audio name
    let folder = TestFolder::new();
    let path = folder.path().join("song.mp3");
    std::fs::write(&path, "not music").expect("written");

    // When its tags are read
    let tags = read_tags(&path);

    // Then it is an error
    tags.expect_err("not audio");
}

#[test]
fn reads_gains_written_with_their_unit() {
    // Given gain texts
    let texts = ["-6.50 dB", "+2.1dB", "loud"];

    // When they are read
    let gains: Vec<Option<f32>> = texts.into_iter().map(parse_gain).collect();

    // Then only numbers count
    assert_eq!(gains, [Some(-6.5), Some(2.1), None]);
}
