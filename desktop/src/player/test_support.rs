//! Tracks and a recording engine for tests, here and in the pages that use the player.

use std::sync::{Arc, Mutex};

use crate::music::Track;
use crate::platform::audio::{AudioEngine, AudioItem, PlaybackStart};

/// A 200-second track that streams from `https://host/{id}.mp3`.
pub fn track(id: &str) -> Track {
    Track {
        id: id.to_owned(),
        uri: format!("https://host/{id}.mp3"),
        title: id.to_owned(),
        duration_ms: 200_000,
        ..Track::default()
    }
}

pub fn tracks(ids: &[&str]) -> Vec<Track> {
    ids.iter().map(|id| track(id)).collect()
}

pub fn ids<T: AsRef<Track>>(tracks: &[T]) -> Vec<&str> {
    tracks
        .iter()
        .map(|track| track.as_ref().id.as_str())
        .collect()
}

impl AsRef<Self> for Track {
    fn as_ref(&self) -> &Self {
        self
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum EngineCall {
    Load(AudioItem, f64, PlaybackStart),
    SetNext(Option<AudioItem>),
    Play,
    Pause,
    Seek(f64),
    SetVolume(f32),
    Stop,
}

/// Plays nothing and remembers what it was asked.
#[derive(Debug, Default)]
pub struct RecordingEngine {
    calls: Mutex<Vec<EngineCall>>,
    next: Mutex<Option<AudioItem>>,
}

impl RecordingEngine {
    fn record(&self, call: EngineCall) {
        self.calls.lock().unwrap().push(call);
    }

    /// What was asked since the last time this was called.
    pub fn take_calls(&self) -> Vec<EngineCall> {
        std::mem::take(&mut *self.calls.lock().unwrap())
    }

    /// The address that plays after the current item.
    pub fn next_uri(&self) -> Option<String> {
        let next = self.next.lock().unwrap();
        next.as_ref().map(|item| item.uri.clone())
    }
}

impl AudioEngine for RecordingEngine {
    fn load(&self, item: AudioItem, start_seconds: f64, starts: PlaybackStart) {
        self.record(EngineCall::Load(item, start_seconds, starts));
    }

    fn set_next(&self, item: Option<AudioItem>) {
        self.next.lock().unwrap().clone_from(&item);
        self.record(EngineCall::SetNext(item));
    }

    fn play(&self) {
        self.record(EngineCall::Play);
    }

    fn pause(&self) {
        self.record(EngineCall::Pause);
    }

    fn seek(&self, seconds: f64) {
        self.record(EngineCall::Seek(seconds));
    }

    fn set_volume(&self, volume: f32) {
        self.record(EngineCall::SetVolume(volume));
    }

    fn stop(&self) {
        self.record(EngineCall::Stop);
    }
}

/// The recording engine as the player wants it, and a handle to read it back.
pub fn recording_engine() -> (Arc<RecordingEngine>, Arc<dyn AudioEngine>) {
    let engine = Arc::new(RecordingEngine::default());
    let shared: Arc<dyn AudioEngine> = Arc::<RecordingEngine>::clone(&engine);
    (engine, shared)
}
