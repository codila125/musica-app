//! Reads one track from its first real frame to its last, from any position.

use std::io::{ErrorKind, SeekFrom};

use symphonia::core::codecs::CodecParameters;
use symphonia::core::codecs::audio::well_known::CODEC_ID_FLAC;
use symphonia::core::errors::{Error, SeekErrorKind};
use symphonia::core::formats::probe::Hint;
use symphonia::core::formats::{FormatOptions, FormatReader, SeekMode, SeekTo, Track, TrackType};
use symphonia::core::io::{MediaSource, MediaSourceStream};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::packet::Packet;
use symphonia::core::units::{TimeBase, Timestamp};

use super::codec::Codec;
use super::converter::Chunk;
use super::mp4_trim::{Edit, read_edit};
use super::units::{Frame, count, frames_in, index};

/// Sound decoded and dropped before the position asked for, so that the codec has settled by then.
/// FLAC needs none: each of its packets stands alone.
const RUN_UP_SECONDS: f64 = 0.1;
/// Broken packets in a row before a track counts as unplayable.
const MOST_BROKEN_PACKETS: u32 = 100;

/// Where the bytes come from decides how a position is found.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reach {
    /// Reading everything up to a position is cheap, so it can be exact.
    Local,
    /// Reading everything would download it, so a position is estimated.
    Remote,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Sought {
    Done,
    /// There is no way back from here: open the track again.
    NeedsReopening,
}

pub struct Decoder {
    format: Box<dyn FormatReader>,
    codec: Codec,
    track: Track,
    time_base: TimeBase,
    rate: u32,
    reach: Reach,
    is_seekable: bool,
    edit: Edit,
    /// The frame that comes next, counted from the file's own zero; unknown right after a jump.
    position: Option<i64>,
    /// Frames before this one are dropped.
    wanted: i64,
    is_over: bool,
    broken_packets: u32,
}

impl Decoder {
    pub fn open(mut source: Box<dyn MediaSource>, reach: Reach) -> Result<Self, Error> {
        let is_seekable = source.is_seekable();
        let edit = match source.byte_len() {
            Some(length) if is_seekable => {
                let edit = read_edit(&mut source, length)?;
                source.seek(SeekFrom::Start(0))?;
                edit
            }
            _ => None,
        };
        let stream = MediaSourceStream::new(
            source,
            symphonia::core::io::MediaSourceStreamOptions::default(),
        );
        let format = symphonia::default::get_probe().probe(
            &Hint::new(),
            stream,
            FormatOptions::default(),
            MetadataOptions::default(),
        )?;
        let track = playable_track(format.as_ref())?;
        let (rate, codec) = codec_for(&track)?;
        let edit = edit.unwrap_or_else(|| Edit {
            start: codec.delay(),
            length: None,
        });
        Ok(Self {
            format,
            codec,
            time_base: track
                .time_base
                .ok_or(Error::Unsupported("track without a clock"))?,
            track,
            rate,
            reach,
            is_seekable,
            edit,
            position: None,
            wanted: signed(frames_in(edit.start, rate)),
            is_over: false,
            broken_packets: 0,
        })
    }

    /// Seconds, when the file says so.
    pub fn duration(&self) -> Option<f64> {
        self.edit.length.or_else(|| {
            let whole = self.time_base.calc_duration(self.track.duration?)?;
            Some((whole.as_secs_f64() - self.edit.start).max(0.0))
        })
    }

    /// The next piece of the track, or `None` once it is over.
    pub fn next_chunk(&mut self) -> Result<Option<Chunk>, Error> {
        while !self.is_over {
            let packet = match self.format.next_packet() {
                Ok(Some(packet)) => packet,
                Ok(None) => break,
                Err(Error::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => break,
                Err(Error::ResetRequired) => {
                    self.track = playable_track(self.format.as_ref())?;
                    (self.rate, self.codec) = codec_for(&self.track)?;
                    continue;
                }
                Err(error @ Error::DecodeError(_)) => {
                    self.forgive(error)?;
                    continue;
                }
                Err(error) => return Err(error),
            };
            if packet.track_id != self.track.id {
                continue;
            }
            let chunk = self.decode(&packet)?;
            if !chunk.frames.is_empty() {
                return Ok(Some(chunk));
            }
        }
        self.is_over = true;
        Ok(None)
    }

    /// Continues from `seconds` into the track.
    pub fn seek(&mut self, seconds: f64) -> Result<Sought, Error> {
        let start = self.edit.start + seconds.max(0.0);
        // Nothing was read since the last jump when there is no position.
        let current = self.position.unwrap_or(self.wanted);
        self.wanted = signed(frames_in(start, self.rate));
        self.is_over = self.duration().is_some_and(|duration| seconds >= duration);
        let is_ahead = current <= self.wanted;
        let is_untouched = self.position.is_none() && seconds <= 0.0;
        if self.is_over || is_untouched || (!self.is_seekable && is_ahead) {
            return Ok(Sought::Done);
        }
        if !self.is_seekable || (!is_ahead && self.is_flac()) {
            return Ok(Sought::NeedsReopening);
        }
        self.jump(if self.is_flac() {
            start
        } else {
            start - RUN_UP_SECONDS
        })
    }

    /// Symphonia 0.6.1 loses FLAC frames after a jump back that lands exactly on one, as the start
    /// of a track always does: its parser still expects higher frame numbers.
    fn is_flac(&self) -> bool {
        matches!(&self.track.codec_params, Some(CodecParameters::Audio(parameters))
            if parameters.codec == CODEC_ID_FLAC)
    }

    fn jump(&mut self, seconds: f64) -> Result<Sought, Error> {
        let time = symphonia::core::units::Time::try_from_secs_f64(seconds.max(0.0));
        let timestamp = time.and_then(|time| self.time_base.calc_timestamp(time));
        let to = SeekTo::Timestamp {
            ts: timestamp.unwrap_or(Timestamp::new(0)),
            track_id: self.track.id,
        };
        let mode = match self.reach {
            Reach::Local => SeekMode::Accurate,
            Reach::Remote => SeekMode::Coarse,
        };
        match self.format.seek(mode, to) {
            Ok(_) => {
                self.codec.reset();
                self.position = None;
            }
            Err(Error::SeekError(SeekErrorKind::OutOfRange)) => self.is_over = true,
            Err(error) => return Err(error),
        }
        Ok(Sought::Done)
    }

    fn decode(&mut self, packet: &Packet) -> Result<Chunk, Error> {
        let mut chunk = match self.codec.decode(packet) {
            Ok(chunk) => {
                self.broken_packets = 0;
                chunk
            }
            Err(error) => {
                self.forgive(error)?;
                // Silence takes the place of what is broken, so everything after stays in time.
                Chunk {
                    rate: self.rate,
                    frames: silence(self.frames_at(packet.dur.get()), self.rate),
                }
            }
        };
        let start = self.position.unwrap_or_else(|| self.first_frame_of(packet));
        // Vorbis answers the first packet after a jump with nothing: the next one has the position.
        self.position = (!chunk.frames.is_empty())
            .then(|| start.saturating_add(signed(count(chunk.frames.len()))));
        self.keep_wanted(start, &mut chunk.frames);
        Ok(chunk)
    }

    /// Drops what lies before the wanted position or after the end of the track.
    fn keep_wanted(&mut self, start: i64, frames: &mut Vec<Frame>) {
        if let Some(length) = self.edit.length {
            let end = signed(frames_in(self.edit.start + length, self.rate));
            let left = u64::try_from(end.saturating_sub(start)).unwrap_or(0);
            self.is_over = left <= count(frames.len());
            frames.truncate(index(left));
        }
        let early = u64::try_from(self.wanted.saturating_sub(start)).unwrap_or(0);
        frames.drain(..index(early).min(frames.len()));
    }

    fn first_frame_of(&self, packet: &Packet) -> i64 {
        let start = packet.pts.get();
        let distance = signed(self.frames_at(start.unsigned_abs()));
        let start = if start < 0 { -distance } else { distance };
        start.saturating_add(signed(self.frames_at(packet.trim_start.get())))
    }

    /// Converts a length on the file's clock to frames.
    fn frames_at(&self, length: u64) -> u64 {
        let time = self.time_base.calc_duration_saturating(length.into());
        frames_in(time.as_secs_f64(), self.rate)
    }

    fn forgive(&mut self, error: Error) -> Result<(), Error> {
        self.broken_packets += 1;
        let is_forgivable = matches!(error, Error::DecodeError(_) | Error::IoError(_));
        if is_forgivable && self.broken_packets < MOST_BROKEN_PACKETS {
            return Ok(());
        }
        Err(error)
    }
}

/// A damaged file may claim any length, so a second is the most.
fn silence(length: u64, rate: u32) -> Vec<Frame> {
    vec![[0.0, 0.0]; index(length.min(u64::from(rate)))]
}

fn playable_track(format: &dyn FormatReader) -> Result<Track, Error> {
    format
        .first_track_known_codec(TrackType::Audio)
        .cloned()
        .ok_or(Error::Unsupported("no sound in this file"))
}

fn codec_for(track: &Track) -> Result<(u32, Codec), Error> {
    let Some(CodecParameters::Audio(parameters)) = &track.codec_params else {
        return Err(Error::Unsupported("track without a codec"));
    };
    let rate = parameters
        .sample_rate
        .ok_or(Error::Unsupported("track without a sample rate"))?;
    Ok((rate, Codec::new(parameters)?))
}

fn signed(frames: u64) -> i64 {
    i64::try_from(frames).unwrap_or(i64::MAX)
}

#[cfg(test)]
mod tests;
