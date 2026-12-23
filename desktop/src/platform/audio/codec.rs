//! Turns packets into sound: Symphonia for everything but Opus, which it cannot decode.

use rune_audio::OpusDecoder;
use symphonia::core::codecs::audio::well_known::CODEC_ID_OPUS;
use symphonia::core::codecs::audio::{AudioCodecParameters, AudioDecoder, AudioDecoderOptions};
use symphonia::core::errors::Error;
use symphonia::core::packet::Packet;

use super::converter::Chunk;
use super::stereo::to_stereo;
use super::units::{index, seconds_in};

const OPUS_RATE: u32 = 48_000;

pub enum Codec {
    Symphonia(Box<dyn AudioDecoder>),
    Opus(Box<OpusDecoder>),
}

impl Codec {
    pub fn new(parameters: &AudioCodecParameters) -> Result<Self, Error> {
        if parameters.codec == CODEC_ID_OPUS {
            return new_opus(parameters);
        }
        let options = AudioDecoderOptions::default();
        symphonia::default::get_codecs()
            .make_audio_decoder(parameters, &options)
            .map(Self::Symphonia)
    }

    /// Seconds of silence at the start of every file that Symphonia knows of but leaves in.
    pub fn delay(&self) -> f64 {
        match self {
            Self::Symphonia(_) => 0.0,
            Self::Opus(decoder) => seconds_in(u64::from(decoder.pre_skip()), OPUS_RATE),
        }
    }

    /// Forgets the sound before a jump.
    pub fn reset(&mut self) {
        match self {
            Self::Symphonia(decoder) => decoder.reset(),
            Self::Opus(decoder) => decoder.reset(),
        }
    }

    /// Decodes one packet, without the silence its encoder added.
    pub fn decode(&mut self, packet: &Packet) -> Result<Chunk, Error> {
        match self {
            Self::Symphonia(decoder) => {
                let buffer = decoder.decode(packet)?;
                let mut samples = Vec::new();
                buffer.copy_to_vec_interleaved::<f32>(&mut samples);
                let frames = to_stereo(&samples, buffer.num_planes());
                Ok(Chunk {
                    rate: buffer.spec().rate(),
                    frames,
                })
            }
            Self::Opus(decoder) => decode_opus(decoder, packet),
        }
    }
}

fn new_opus(parameters: &AudioCodecParameters) -> Result<Codec, Error> {
    let header = parameters.extra_data.as_deref().unwrap_or_default();
    OpusDecoder::from_opus_head(header)
        .or_else(|_| OpusDecoder::from_dops(header))
        .map(|decoder| Codec::Opus(Box::new(decoder)))
        .map_err(|error| {
            log::warn!("cannot decode this kind of Opus: {error}");
            Error::Unsupported("opus: more than two channels")
        })
}

fn decode_opus(decoder: &mut OpusDecoder, packet: &Packet) -> Result<Chunk, Error> {
    let mut samples = Vec::new();
    decoder
        .decode_packet(&packet.data, &mut samples)
        .map_err(|error| {
            log::debug!("skipped a broken Opus packet: {error}");
            Error::DecodeError("opus: broken packet")
        })?;
    let mut frames = to_stereo(&samples, usize::from(decoder.channels()));
    frames.truncate(frames.len().saturating_sub(index(packet.trim_end.get())));
    frames.drain(..index(packet.trim_start.get()).min(frames.len()));
    Ok(Chunk {
        rate: OPUS_RATE,
        frames,
    })
}
