//! Finds the silence an AAC encoder adds around a track in an MP4 file, which Symphonia leaves in.
//!
//! Files say it in one of two ways: an edit list (`elst`), or Apple's older `iTunSMPB` note.

use std::io::{self, Read, Seek, SeekFrom};
use std::ops::Range;

/// The part of the decoded sound that belongs to the track, in seconds.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Edit {
    pub start: f64,
    pub length: Option<f64>,
}

/// Longer than any real edit list or note, so a broken file cannot ask for all memory.
const MOST_BYTES: u64 = 64 * 1024;
const GAPLESS_NOTE: &[u8] = b"iTunSMPB";
/// What precedes the boxes inside `meta`, and the text inside `data`.
const VERSION_AND_FLAGS: u64 = 4;
const DATA_HEADER: usize = 8;

/// Reads the edit of the first track. Leaves the position of `file` anywhere.
pub fn read_edit<F: Read + Seek>(file: &mut F, length: u64) -> io::Result<Option<Edit>> {
    let mut boxes = Boxes { file };
    let whole = 0..length;
    if boxes.find(&whole, *b"ftyp")?.is_none() {
        return Ok(None);
    }
    let Some(movie) = boxes.find(&whole, *b"moov")? else {
        return Ok(None);
    };
    let Some(track) = boxes.find(&movie, *b"trak")? else {
        return Ok(None);
    };
    let movie_scale = boxes.time_scale(&movie, &[*b"mvhd"])?;
    let track_scale = boxes.time_scale(&track, &[*b"mdia", *b"mdhd"])?;
    if let Some(edit) = boxes.gapless_note(&movie, track_scale)? {
        return Ok(Some(edit));
    }
    let Some(list) = boxes.descend(&track, &[*b"edts", *b"elst"])? else {
        return Ok(None);
    };
    Ok(parse_edit_list(
        &boxes.contents(&list)?,
        movie_scale,
        track_scale,
    ))
}

/// The name of a box and where its contents are.
type Found = ([u8; 4], Range<u64>);

struct Boxes<'file, F> {
    file: &'file mut F,
}

impl<F: Read + Seek> Boxes<'_, F> {
    /// The first box called `name` directly inside `parent`, without its header.
    fn find(&mut self, parent: &Range<u64>, name: [u8; 4]) -> io::Result<Option<Range<u64>>> {
        let mut start = parent.start;
        while let Some((found, contents)) = self.header(start, parent.end)? {
            if found == name {
                return Ok(Some(contents));
            }
            start = contents.end;
        }
        Ok(None)
    }

    fn descend(&mut self, parent: &Range<u64>, path: &[[u8; 4]]) -> io::Result<Option<Range<u64>>> {
        let mut inside = parent.clone();
        for name in path {
            let Some(child) = self.find(&inside, *name)? else {
                return Ok(None);
            };
            inside = child;
        }
        Ok(Some(inside))
    }

    fn header(&mut self, start: u64, end: u64) -> io::Result<Option<Found>> {
        if start.saturating_add(8) > end {
            return Ok(None);
        }
        self.file.seek(SeekFrom::Start(start))?;
        let mut size = [0; 4];
        let mut name = [0; 4];
        self.file.read_exact(&mut size)?;
        self.file.read_exact(&mut name)?;
        let (header, size) = match u32::from_be_bytes(size) {
            0 => (8, end - start),
            1 => {
                let mut long = [0; 8];
                self.file.read_exact(&mut long)?;
                (16, u64::from_be_bytes(long))
            }
            size => (8, u64::from(size)),
        };
        let box_end = start.saturating_add(size).min(end);
        Ok((size >= header).then_some((name, start + header..box_end)))
    }

    fn contents(&mut self, range: &Range<u64>) -> io::Result<Vec<u8>> {
        self.file.seek(SeekFrom::Start(range.start))?;
        let mut bytes = Vec::new();
        let length = range.end.saturating_sub(range.start).min(MOST_BYTES);
        Read::by_ref(self.file)
            .take(length)
            .read_to_end(&mut bytes)?;
        Ok(bytes)
    }

    /// Units per second in a `mvhd` or `mdhd` box.
    fn time_scale(&mut self, parent: &Range<u64>, path: &[[u8; 4]]) -> io::Result<Option<u32>> {
        let Some(header) = self.descend(parent, path)? else {
            return Ok(None);
        };
        let bytes = self.contents(&header)?;
        let offset = if bytes.first() == Some(&1) { 20 } else { 12 };
        Ok(number::<4>(&bytes, offset).map(u32::from_be_bytes))
    }

    fn gapless_note(&mut self, movie: &Range<u64>, scale: Option<u32>) -> io::Result<Option<Edit>> {
        let (Some(scale), Some(meta)) = (scale, self.descend(movie, &[*b"udta", *b"meta"])?) else {
            return Ok(None);
        };
        let meta = meta.start + VERSION_AND_FLAGS..meta.end;
        let Some(tags) = self.find(&meta, *b"ilst")? else {
            return Ok(None);
        };
        let mut start = tags.start;
        while let Some((name, tag)) = self.header(start, tags.end)? {
            start = tag.end;
            if name == *b"----" && self.is_gapless_note(&tag)? {
                let text = self.find(&tag, *b"data")?.map(|data| self.contents(&data));
                let text = text.transpose()?.unwrap_or_default();
                return Ok(parse_gapless_note(
                    text.get(DATA_HEADER..).unwrap_or_default(),
                    scale,
                ));
            }
        }
        Ok(None)
    }

    fn is_gapless_note(&mut self, tag: &Range<u64>) -> io::Result<bool> {
        let Some(name) = self.find(tag, *b"name")? else {
            return Ok(false);
        };
        Ok(self.contents(&name)?.ends_with(GAPLESS_NOTE))
    }
}

fn number<const SIZE: usize>(bytes: &[u8], offset: usize) -> Option<[u8; SIZE]> {
    bytes.get(offset..)?.first_chunk().copied()
}

/// Takes the first edit that plays something; one before it can only hold back the start.
fn parse_edit_list(bytes: &[u8], movie: Option<u32>, track: Option<u32>) -> Option<Edit> {
    let is_long = bytes.first() == Some(&1);
    let entry_size = if is_long { 20 } else { 12 };
    bytes.get(8..)?.chunks_exact(entry_size).find_map(|entry| {
        let (length, start) = if is_long {
            (
                u64::from_be_bytes(number(entry, 0)?),
                i64::from_be_bytes(number(entry, 8)?),
            )
        } else {
            let start = i32::from_be_bytes(number(entry, 4)?);
            (
                u64::from(u32::from_be_bytes(number(entry, 0)?)),
                i64::from(start),
            )
        };
        let start = u64::try_from(start).ok()?;
        Some(Edit {
            start: super::units::seconds_in(start, track?),
            length: (length > 0).then_some(super::units::seconds_in(length, movie?)),
        })
    })
}

/// ` 00000000 <frames before> <frames after> <frames of the track> ...`, in hexadecimal.
fn parse_gapless_note(text: &[u8], scale: u32) -> Option<Edit> {
    let text = std::str::from_utf8(text).ok()?;
    let mut words = text.split_ascii_whitespace().skip(1);
    let start = u64::from_str_radix(words.next()?, 16).ok()?;
    let length = u64::from_str_radix(words.nth(1)?, 16).ok()?;
    Some(Edit {
        start: super::units::seconds_in(start, scale),
        length: (length > 0).then_some(super::units::seconds_in(length, scale)),
    })
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::*;

    fn edit_of(file: &[u8]) -> Option<Edit> {
        read_edit(&mut Cursor::new(file), count(file)).unwrap()
    }

    fn count(file: &[u8]) -> u64 {
        file.len().try_into().unwrap()
    }

    #[test]
    fn reads_an_edit_list() {
        // Given a file made by ffmpeg
        let file = include_bytes!("../../../tests-assets/half-b.m4a");

        // When its edit is read
        let edit = edit_of(file);

        // Then the encoder's 1,024 frames are left out and the length is exact
        let expected = Edit {
            start: 1_024.0 / 44_100.0,
            length: Some(22_100.0 / 44_100.0),
        };
        assert_eq!(edit, Some(expected));
    }

    #[test]
    fn reads_the_note_apple_writes() {
        // Given a file made by Apple's own encoder
        let file = include_bytes!("../../../tests-assets/half-b-apple.m4a");

        // When its edit is read
        let edit = edit_of(file);

        // Then the encoder's 2,112 frames are left out
        let expected = Edit {
            start: 2_112.0 / 44_100.0,
            length: Some(22_100.0 / 44_100.0),
        };
        assert_eq!(edit, Some(expected));
    }

    #[test]
    fn finds_nothing_in_other_or_broken_files() {
        // Given a FLAC file, and an MP4 file cut off in the middle of its description
        let flac = include_bytes!("../../../tests-assets/half-b.flac");
        let broken = include_bytes!("../../../tests-assets/half-b.m4a")
            .get(..200)
            .unwrap();

        // When their edits are read
        let edits = [edit_of(flac), edit_of(broken)];

        // Then there are none, and nothing breaks
        assert_eq!(edits, [None, None]);
    }

    #[test]
    fn skips_an_edit_that_plays_nothing() {
        // Given a list that waits first and then plays from unit 512
        let mut list = vec![0; 8];
        for value in [10u32, u32::MAX, 0, 2_000, 512, 0] {
            list.extend(value.to_be_bytes());
        }

        // When it is parsed
        let edit = parse_edit_list(&list, Some(1_000), Some(1_024));

        // Then the edit that plays is the one used
        assert_eq!(
            edit,
            Some(Edit {
                start: 0.5,
                length: Some(2.0)
            })
        );
    }
}
