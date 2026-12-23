use std::sync::Mutex;
use std::time::Duration;

use super::shuffle::seeded_picker;
use super::test_support::{EngineCall, RecordingEngine, recording_engine, track, tracks};
use super::*;
use crate::music::SourceKind;
use crate::platform::audio::AudioEvent;

mod queues;
mod remembering;
mod transport;

const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);

/// A player on a recording engine, with a clock the test moves.
struct Stage {
    player: Player,
    engine: Arc<RecordingEngine>,
    downloaded: Arc<Mutex<Vec<String>>>,
    now: Instant,
}

impl Stage {
    fn new() -> Self {
        Self::with_picks(Box::new(|bound| bound - 1))
    }

    fn with_picks(pick_index: PickIndex) -> Self {
        let (engine, shared) = recording_engine();
        let downloaded = Arc::new(Mutex::new(Vec::<String>::new()));
        let known = Arc::clone(&downloaded);
        let player = Player::new(PlayerParts {
            engine: shared,
            resolve_address: Box::new(move |track| {
                if known.lock().unwrap().contains(&track.id) {
                    format!("file:///saved/{}.mp3", track.id)
                } else {
                    track.uri.clone()
                }
            }),
            pick_index,
        });
        Self {
            player,
            engine,
            downloaded,
            now: Instant::now(),
        }
    }

    /// The songs page lists `ids` and the listener clicked `playing`.
    fn playing(ids: &[&str], playing: &str) -> Self {
        let mut stage = Self::new();
        stage.register(ids, PlaybackMode::Normal);
        stage.click(playing);
        stage.engine.take_calls();
        stage
    }

    fn register(&mut self, ids: &[&str], mode: PlaybackMode) {
        let source = QueueSource {
            origin: SONGS,
            tracks: tracks(ids),
            mode,
        };
        self.player.register_queue(source, self.now);
    }

    fn click(&mut self, id: &str) {
        self.player.toggle_track(&track(id), &SONGS, self.now);
    }

    fn wait(&mut self, seconds: f64) {
        self.now += Duration::from_secs_f64(seconds);
    }

    fn event(&mut self, event: AudioEvent) {
        self.player.handle(event, self.now);
    }

    /// The engine reaches `seconds` of a 200-second song, long after any seek.
    fn reach(&mut self, seconds: f64) {
        self.wait(5.0);
        self.event(AudioEvent::Position {
            seconds,
            duration: Some(200.0),
        });
    }

    fn advanced(&mut self, id: &str) {
        self.event(AudioEvent::Advanced {
            track_id: id.to_owned(),
        });
    }

    fn finished(&mut self, id: &str) {
        self.event(AudioEvent::Finished {
            track_id: id.to_owned(),
        });
    }

    fn failed(&mut self, id: &str, failure: PlaybackFailure) {
        self.event(AudioEvent::Failed {
            track_id: id.to_owned(),
            failure,
        });
    }

    fn current(&self) -> Option<&str> {
        self.player.current_track().map(|track| track.id.as_str())
    }

    fn position(&self) -> f64 {
        self.player.progress(self.now).position_seconds
    }

    /// Empty when nothing follows.
    fn next_uri(&self) -> String {
        self.engine.next_uri().unwrap_or_default()
    }
}

fn stream(id: &str) -> String {
    track(id).uri
}

fn load(id: &str, seconds: f64, starts: PlaybackStart) -> EngineCall {
    let item = AudioItem {
        track_id: id.to_owned(),
        uri: track(id).uri,
    };
    EngineCall::Load(item, seconds, starts)
}
