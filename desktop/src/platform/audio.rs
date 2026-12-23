//! What the player asks of the audio engine, and what the engine reports back.

mod codec;
mod converter;
mod decoder;
mod download;
mod engine;
mod feed;
mod mp4_trim;
mod native;
mod output;
mod renderer;
mod resampler;
pub mod silent;
mod source;
mod stereo;
#[cfg(test)]
mod test_server;
#[cfg(test)]
mod test_support;
mod units;

use std::fmt;

pub use native::NativeAudio;

/// Something the engine can open: a `file://` or `http(s)://` address, and the track it belongs to.
#[derive(Clone, PartialEq, Eq)]
pub struct AudioItem {
    pub track_id: String,
    pub uri: String,
}

impl fmt::Debug for AudioItem {
    /// Leaves the address out, because it can carry a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("AudioItem")
            .field("track_id", &self.track_id)
            .finish_non_exhaustive()
    }
}

/// Why a track stopped: nothing answered, or the audio itself could not be played.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlaybackFailure {
    Unreachable,
    Unplayable,
}

#[derive(Clone, Debug, PartialEq)]
pub enum AudioEvent {
    /// The engine moved on by itself, without a gap, to the item given to `set_next`.
    Advanced {
        track_id: String,
    },
    /// The last item ended and nothing was queued after it.
    Finished {
        track_id: String,
    },
    Failed {
        track_id: String,
        failure: PlaybackFailure,
    },
    Buffering(bool),
    /// Sent about four times a second while playing, and at once after a seek.
    Position {
        seconds: f64,
        duration: Option<f64>,
    },
}

/// Plays one item and, without a gap, the one after it. Calls return at once and never block.
pub trait AudioEngine: fmt::Debug + Send + Sync {
    /// Replaces whatever is loaded and starts `item` at `start_seconds`.
    fn load(&self, item: AudioItem, start_seconds: f64, starts: PlaybackStart);
    /// Prepares what follows the current item; `None` lets playback end after it.
    fn set_next(&self, item: Option<AudioItem>);
    fn play(&self);
    fn pause(&self);
    fn seek(&self, seconds: f64);
    /// 0 is silent, 1 is full volume. Changes glide, so they never click.
    fn set_volume(&self, volume: f32);
    fn stop(&self);
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlaybackStart {
    Playing,
    Paused,
}
