//! What an audio file says about itself.

use std::fmt;
use std::path::Path;

use lofty::file::{AudioFile as _, TaggedFileExt as _};
use lofty::tag::{Accessor as _, ItemKey, Tag};

#[derive(Clone, Debug, Default, PartialEq)]
pub struct FileTags {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub year: Option<u32>,
    pub disc_number: Option<u32>,
    pub track_number: Option<u32>,
    pub duration_ms: u64,
    /// `ReplayGain` of this track, in decibels.
    pub gain_db: Option<f32>,
    /// The embedded cover picture, as the file holds it.
    pub cover: Option<Vec<u8>>,
}

/// The file could not be opened or is not audio Musica can read.
#[derive(Debug)]
pub struct TagError(lofty::error::FileParseError);

impl fmt::Display for TagError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(formatter)
    }
}

impl std::error::Error for TagError {}

fn non_empty(text: Option<&str>) -> Option<String> {
    let text = text?.trim();
    (!text.is_empty()).then(|| text.to_owned())
}

/// Reads "-6.50 dB" and the like.
fn parse_gain(text: &str) -> Option<f32> {
    let number = text.trim().trim_end_matches(['d', 'D', 'b', 'B']).trim();
    number.parse().ok().filter(|gain: &f32| gain.is_finite())
}

fn fill(tags: &mut FileTags, tag: &Tag) {
    tags.title = non_empty(tag.title().as_deref());
    tags.artist = non_empty(tag.artist().as_deref());
    tags.album = non_empty(tag.album().as_deref());
    tags.album_artist = non_empty(tag.get_string(ItemKey::AlbumArtist));
    tags.year = tag.date().map(|date| u32::from(date.year));
    tags.disc_number = tag.disk();
    tags.track_number = tag.track();
    tags.gain_db = tag
        .get_string(ItemKey::ReplayGainTrackGain)
        .and_then(parse_gain);
    tags.cover = tag
        .pictures()
        .first()
        .map(|picture| picture.data().to_vec());
}

pub fn read_tags(path: &Path) -> Result<FileTags, TagError> {
    let file = lofty::read_from_path(path).map_err(TagError)?;
    let duration = file.properties().duration();
    let mut tags = FileTags {
        duration_ms: u64::try_from(duration.as_millis()).unwrap_or(u64::MAX),
        ..FileTags::default()
    };
    if let Some(tag) = file.primary_tag().or_else(|| file.first_tag()) {
        fill(&mut tags, tag);
    }
    Ok(tags)
}

/// The lyrics written into the file, plain or LRC.
pub fn read_lyrics(path: &Path) -> Result<Option<String>, TagError> {
    let file = lofty::read_from_path(path).map_err(TagError)?;
    let lyrics = file.tags().iter().find_map(|tag| {
        let text = tag
            .get_string(ItemKey::Lyrics)
            .or_else(|| tag.get_string(ItemKey::UnsyncLyrics));
        non_empty(text)
    });
    Ok(lyrics)
}

#[cfg(test)]
pub mod testing;

#[cfg(test)]
mod tests;
