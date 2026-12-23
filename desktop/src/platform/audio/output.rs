//! The sound card.

use std::fmt;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{
    BufferSize, Device, ErrorKind, FromSample, I24, SampleFormat, SizedSample, Stream,
    StreamConfig, SupportedBufferSize,
};

use rtrb::Producer;

use super::renderer::{Link, Renderer, new_ring};
use super::units::Frame;

/// Frames the sound card asks for at a time, about 85 ms: each time wakes the processor.
const FRAMES_AT_ONCE: u32 = 4096;

/// Opens the current sound card. Tests have one that plays into memory.
pub trait Speaker {
    /// Starts asking for sound. Sets `is_lost` when the sound card goes away.
    fn open(&self, link: &Arc<Link>, is_lost: Arc<AtomicBool>) -> Result<Opened, NoOutput>;
}

pub struct Opened {
    pub output: Box<dyn Output>,
    /// Takes the sound to play, at `rate` frames per second.
    pub ring: Producer<Frame>,
    pub rate: u32,
}

/// An open sound card. Dropping it closes it.
pub trait Output {
    /// Lets the hardware rest, or wakes it. While it rests, nothing asks for sound.
    fn set_awake(&self, is_awake: bool) -> Result<(), NoOutput>;
}

#[derive(Debug, PartialEq, Eq)]
pub struct NoOutput(pub String);

impl fmt::Display for NoOutput {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl From<cpal::Error> for NoOutput {
    fn from(error: cpal::Error) -> Self {
        Self(error.to_string())
    }
}

pub struct SystemSpeaker;

impl Speaker for SystemSpeaker {
    fn open(&self, link: &Arc<Link>, is_lost: Arc<AtomicBool>) -> Result<Opened, NoOutput> {
        let device = cpal::default_host()
            .default_output_device()
            .ok_or_else(|| NoOutput("there is no sound card".to_owned()))?;
        let format = device.default_output_config()?;
        let mut config = format.config();
        // Linux sound servers choose for themselves.
        if cfg!(target_os = "macos") {
            config.buffer_size = large_buffer(*format.buffer_size());
        }
        let rate = config.sample_rate;
        let (ring, renderer) = new_ring(link, rate);
        let stream = Opening {
            device,
            config,
            renderer,
            is_lost,
        };
        let stream = match format.sample_format() {
            SampleFormat::F32 => stream.start::<f32>(),
            SampleFormat::F64 => stream.start::<f64>(),
            SampleFormat::I16 => stream.start::<i16>(),
            SampleFormat::I24 => stream.start::<I24>(),
            SampleFormat::I32 => stream.start::<i32>(),
            SampleFormat::U8 => stream.start::<u8>(),
            SampleFormat::U16 => stream.start::<u16>(),
            other => return Err(NoOutput(format!("the sound card wants {other} samples"))),
        }?;
        Ok(Opened {
            output: Box::new(SystemOutput(stream)),
            ring,
            rate,
        })
    }
}

/// As close to `FRAMES_AT_ONCE` as the sound card allows.
fn large_buffer(supported: SupportedBufferSize) -> BufferSize {
    match supported {
        SupportedBufferSize::Range { min, max } => {
            BufferSize::Fixed(FRAMES_AT_ONCE.min(max).max(min))
        }
        SupportedBufferSize::Unknown => BufferSize::Default,
    }
}

struct SystemOutput(Stream);

impl Output for SystemOutput {
    fn set_awake(&self, is_awake: bool) -> Result<(), NoOutput> {
        let result = if is_awake {
            self.0.play()
        } else {
            self.0.pause()
        };
        Ok(result?)
    }
}

struct Opening {
    device: Device,
    config: StreamConfig,
    renderer: Renderer,
    is_lost: Arc<AtomicBool>,
}

impl Opening {
    fn start<S: SizedSample + FromSample<f32>>(self) -> Result<Stream, cpal::Error> {
        let Self {
            device,
            config,
            mut renderer,
            is_lost,
        } = self;
        let channels = usize::from(config.channels);
        let stream = device.build_output_stream(
            config,
            move |output: &mut [S], _| renderer.render(output, channels, S::from_sample_),
            move |error| match error.kind() {
                // The sound goes on by itself after these, on the new device if there is one.
                ErrorKind::DeviceChanged | ErrorKind::Xrun | ErrorKind::RealtimeDenied => {}
                _ => is_lost.store(true, Ordering::Release),
            },
            None,
        )?;
        stream.play()?;
        Ok(stream)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_for_no_more_than_the_sound_card_takes() {
        // Given sound cards with room for much, for little, and that do not say
        let cards = [
            SupportedBufferSize::Range { min: 15, max: 8192 },
            SupportedBufferSize::Range { min: 15, max: 512 },
            SupportedBufferSize::Unknown,
        ];

        // When a buffer is chosen for each
        let sizes = cards.map(large_buffer);

        // Then it is large where it can be
        let expected = [
            BufferSize::Fixed(FRAMES_AT_ONCE),
            BufferSize::Fixed(512),
            BufferSize::Default,
        ];
        assert_eq!(sizes, expected);
    }
}
