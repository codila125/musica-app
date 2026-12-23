use std::io::{self, Cursor, Read, Seek};

use super::*;
use crate::platform::audio::test_support::{asset, shift, tone_error, wav};

/// A stream that only goes forward, like one being transcoded.
struct OneWay(Cursor<Vec<u8>>);

impl Read for OneWay {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        self.0.read(buffer)
    }
}

impl Seek for OneWay {
    fn seek(&mut self, _: SeekFrom) -> io::Result<u64> {
        Err(ErrorKind::Unsupported.into())
    }
}

impl MediaSource for OneWay {
    fn is_seekable(&self) -> bool {
        false
    }

    fn byte_len(&self) -> Option<u64> {
        None
    }
}

fn open(bytes: Vec<u8>) -> Decoder {
    Decoder::open(Box::new(Cursor::new(bytes)), Reach::Local).unwrap()
}

fn rest_of(decoder: &mut Decoder) -> Vec<Frame> {
    let mut frames = Vec::new();
    while let Some(chunk) = decoder.next_chunk().unwrap() {
        frames.extend(chunk.frames);
    }
    frames
}

/// Opens the file again when its decoder asks for that, as a feed does.
fn go_back(mut decoder: Decoder, name: &str, seconds: f64) -> Decoder {
    if decoder.seek(seconds).unwrap() == Sought::NeedsReopening {
        decoder = open(asset(name));
        assert_eq!(decoder.seek(seconds).unwrap(), Sought::Done);
    }
    decoder
}

/// Asserts that a file holds the second half of the tone: every frame of it, each in its place.
fn assert_second_half(name: &str, rate: u32) {
    let (start, end) = if rate == 48_000 {
        (24_010, 48_000)
    } else {
        (22_000, 44_100)
    };
    let mut decoder = open(asset(name));
    let duration = decoder.duration().unwrap();

    let frames = rest_of(&mut decoder);

    assert_eq!(
        frames.len(),
        usize::try_from(end - start).unwrap(),
        "{name}"
    );
    assert_eq!(shift(&frames, rate, start), 0, "{name}");
    assert!(
        (duration - f64::from(end - start) / f64::from(rate)).abs() < 0.001,
        "{name}"
    );
}

#[test]
fn plays_lossless_files_exactly() {
    // Given the same half of a tone in every lossless format
    let names = ["half-b.flac", "half-b-alac.m4a"];

    // When each is decoded
    // Then every frame is there and right
    for name in names {
        assert_second_half(name, 44_100);
        assert!(tone_error(&rest_of(&mut open(asset(name))), 44_100, 22_000) < 0.0001);
    }
}

#[test]
fn removes_the_silence_that_encoders_add() {
    // Given the same half of a tone in every lossy format
    let names = ["half-b.mp3", "half-b.m4a", "half-b-apple.m4a", "half-b.ogg"];

    // When each is decoded
    // Then it has the original's length and lines up with it
    for name in names {
        assert_second_half(name, 44_100);
    }
    assert_second_half("half-b.opus", 48_000);
}

#[test]
fn plays_uncompressed_files() {
    // Given a WAV file and an AIFF file
    let mut wav = open(wav(48_000, 0..4_800));
    let mut aiff = open(asset("short.aiff"));

    // When they are decoded
    let (wav, aiff) = (rest_of(&mut wav), rest_of(&mut aiff));

    // Then both are exact
    assert_eq!(wav.len(), 4_800);
    assert!(tone_error(&wav, 48_000, 0) < 0.0001);
    assert_eq!(aiff.len(), 2_205);
    assert!(tone_error(&aiff, 44_100, 22_000) < 0.0001);
}

#[test]
fn continues_on_the_exact_frame_after_a_jump() {
    // Given files that are opened and partly played
    let names = [
        "half-b.flac",
        "half-b-alac.m4a",
        "half-b.mp3",
        "half-b.m4a",
        "half-b-apple.m4a",
        "half-b.ogg",
    ];
    let jump = |name: &str| {
        let mut decoder = open(asset(name));
        decoder.next_chunk().unwrap();
        decoder.seek(0.25).unwrap();
        rest_of(&mut decoder)
    };

    // When each jumps to the middle
    let rests = names.map(jump);

    // Then what follows is the tone from that frame on
    for (name, frames) in names.iter().zip(rests) {
        assert_eq!(frames.len(), 22_100 - 11_025, "{name}");
        assert_eq!(shift(&frames, 44_100, 22_000 + 11_025), 0, "{name}");
    }
}

#[test]
fn goes_back_after_the_end() {
    // Given files that are played to their end
    let names = [
        "half-b.flac",
        "half-b-alac.m4a",
        "half-b.mp3",
        "half-b.m4a",
        "half-b.ogg",
        "half-b.opus",
    ];
    let replay = |name: &str| {
        let mut decoder = open(asset(name));
        let whole = rest_of(&mut decoder).len();
        let again = rest_of(&mut go_back(decoder, name, 0.0)).len();
        decoder = open(asset(name));
        rest_of(&mut decoder);
        (whole, again, rest_of(&mut go_back(decoder, name, 0.2)))
    };

    // When each goes back to its start, and then to a later position
    let results = names.map(replay);

    // Then all of it plays again, and the rest is in its place
    for (name, (whole, again, rest)) in names.iter().zip(results) {
        let (rate, start) = if name.ends_with("opus") {
            (48_000, 24_010)
        } else {
            (44_100, 22_000)
        };
        assert_eq!(whole, again, "{name}");
        assert_eq!(shift(&rest, rate, start + rate / 5), 0, "{name}");
    }
}

#[test]
fn is_over_when_asked_for_a_position_after_the_end() {
    // Given a half-second file
    let mut decoder = open(asset("half-b.mp3"));

    // When it jumps past the end
    let sought = decoder.seek(9.0).unwrap();

    // Then nothing is left to play
    assert_eq!(sought, Sought::Done);
    assert_eq!(decoder.next_chunk().unwrap(), None);
}

#[test]
fn moves_forward_in_a_stream_that_cannot_jump() {
    // Given a stream that only goes forward
    let source = OneWay(Cursor::new(asset("half-b.mp3")));
    let mut decoder = Decoder::open(Box::new(source), Reach::Remote).unwrap();

    // When it is asked for a later position, and then for an earlier one
    let later = decoder.seek(0.25).unwrap();
    let frames = rest_of(&mut decoder);
    let earlier = decoder.seek(0.1).unwrap();

    // Then it plays on to the first, and has to be opened again for the second
    assert_eq!(later, Sought::Done);
    assert_eq!(frames.len(), 22_100 - 11_025);
    assert_eq!(shift(&frames, 44_100, 22_000 + 11_025), 0);
    assert_eq!(earlier, Sought::NeedsReopening);
}

#[test]
fn refuses_what_is_not_sound() {
    // Given an error page where a track should be
    let page = b"<html><body>Not here</body></html>".repeat(50);

    // When it is opened
    let opened = Decoder::open(Box::new(Cursor::new(page)), Reach::Local);

    // Then it fails
    assert!(opened.is_err());
}

#[test]
fn plays_on_over_a_broken_packet() {
    // Given a FLAC file with damage in the middle
    let mut bytes = asset("half-b.flac");
    let middle = bytes.len() / 2;
    bytes[middle..middle + 40].fill(0xAA);

    // When it is decoded
    let frames = rest_of(&mut open(bytes));

    // Then its start is intact and it goes on to the end of the file
    assert!(tone_error(&frames[..4_000], 44_100, 22_000) < 0.0001);
    assert!(frames.len() > 15_000);
}

#[test]
fn replaces_a_broken_packet_with_a_second_of_silence_at_most() {
    // Given a broken packet that claims to last for ages, and an ordinary one
    let lengths = [u64::MAX, 1_024];

    // When silence takes their place
    let silences = lengths.map(|length| silence(length, 44_100).len());

    // Then a damaged file cannot use up the memory
    assert_eq!(silences, [44_100, 1_024]);
}
