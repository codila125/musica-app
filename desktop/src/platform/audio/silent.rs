//! An engine that makes no sound, for when the real one cannot start and for pictures of the app.

use super::{AudioEngine, AudioItem, PlaybackStart};

#[derive(Clone, Copy, Debug)]
pub struct SilentAudio;

impl AudioEngine for SilentAudio {
    fn load(&self, _: AudioItem, _: f64, _: PlaybackStart) {}
    fn set_next(&self, _: Option<AudioItem>) {}
    fn play(&self) {}
    fn pause(&self) {}
    fn seek(&self, _: f64) {}
    fn set_volume(&self, _: f32) {}
    fn stop(&self) {}
}
