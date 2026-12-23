//! Small real audio files for tests.

use std::fs;
use std::path::Path;

use lofty::config::WriteOptions;
use lofty::picture::{MimeType, Picture, PictureType};
use lofty::tag::{Accessor as _, ItemKey, Tag, TagExt as _, TagType, items::Timestamp};

use super::FileTags;

const SAMPLE_RATE: u32 = 1000;

/// A silent mono WAV file of the given length.
fn silence(duration_ms: u64) -> Vec<u8> {
    let samples = u32::try_from(duration_ms).expect("a short song") * (SAMPLE_RATE / 1000);
    let mut bytes = Vec::new();
    bytes.extend(b"RIFF");
    bytes.extend((36 + samples).to_le_bytes());
    bytes.extend(b"WAVEfmt ");
    bytes.extend(16_u32.to_le_bytes());
    bytes.extend([1, 0, 1, 0]);
    bytes.extend(SAMPLE_RATE.to_le_bytes());
    bytes.extend(SAMPLE_RATE.to_le_bytes());
    bytes.extend([1, 0, 8, 0]);
    bytes.extend(b"data");
    bytes.extend(samples.to_le_bytes());
    bytes.resize(bytes.len() + samples as usize, 128);
    bytes
}

/// Writes a WAV file that is as long as, and says, what `tags` says.
pub fn write_song(path: &Path, tags: &FileTags, lyrics: Option<&str>) {
    fs::create_dir_all(path.parent().expect("in a folder")).expect("created");
    fs::write(path, silence(tags.duration_ms)).expect("written");
    let mut tag = Tag::new(TagType::Id3v2);
    if let Some(title) = &tags.title {
        tag.set_title(title.clone());
    }
    if let Some(artist) = &tags.artist {
        tag.set_artist(artist.clone());
    }
    if let Some(album) = &tags.album {
        tag.set_album(album.clone());
    }
    if let Some(year) = tags.year {
        tag.set_date(Timestamp {
            year: u16::try_from(year).expect("a year"),
            ..Timestamp::default()
        });
    }
    if let Some(number) = tags.track_number {
        tag.set_track(number);
    }
    let texts = [
        (ItemKey::AlbumArtist, tags.album_artist.clone()),
        (
            ItemKey::ReplayGainTrackGain,
            tags.gain_db.map(|gain| format!("{gain:.2} dB")),
        ),
        (ItemKey::UnsyncLyrics, lyrics.map(ToOwned::to_owned)),
    ];
    for (key, text) in texts {
        if let Some(text) = text {
            tag.insert_text(key, text);
        }
    }
    if let Some(cover) = &tags.cover {
        tag.push_picture(
            Picture::unchecked(cover.clone())
                .pic_type(PictureType::CoverFront)
                .mime_type(MimeType::Jpeg)
                .build(),
        );
    }
    if !tag.is_empty() {
        tag.save_to_path(path, WriteOptions::default())
            .expect("tagged");
    }
}
