//! The audio engine of this computer, on a thread of its own.

use std::fmt;
use std::io;
use std::ops::ControlFlow;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::Duration;

use super::engine::Engine;
use super::output::SystemSpeaker;
use super::{AudioEngine, AudioEvent, AudioItem, PlaybackStart};

/// How often the engine looks after itself while something plays: well within its 0.4 s of sound.
const BUSY_INTERVAL: Duration = Duration::from_millis(15);
/// While a track is paused, only a lost sound card or a failed track can happen.
const PAUSED_INTERVAL: Duration = Duration::from_secs(1);

enum Command {
    Load {
        item: AudioItem,
        start_seconds: f64,
        starts: PlaybackStart,
    },
    SetNext(Option<AudioItem>),
    SetPlaying(bool),
    Seek(f64),
    SetVolume(f32),
    Stop,
}

/// Plays through the default sound card. Sound stops when this is dropped.
pub struct NativeAudio {
    commands: Sender<Command>,
}

impl fmt::Debug for NativeAudio {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("NativeAudio")
    }
}

impl NativeAudio {
    /// Starts the engine. The sound card is opened with the first track, so a computer without one
    /// can still start the app. `on_event` runs on the engine's thread and must return quickly.
    pub fn start(on_event: impl Fn(AudioEvent) + Send + Sync + 'static) -> io::Result<Self> {
        let (commands, received) = mpsc::channel();
        thread::Builder::new()
            .name("musica audio".to_owned())
            .spawn(move || {
                let mut engine = Engine::new(Box::new(SystemSpeaker), Box::new(on_event));
                while next_step(&mut engine, &received).is_continue() {}
            })?;
        Ok(Self { commands })
    }

    fn send(&self, command: Command) {
        if self.commands.send(command).is_err() {
            log::error!("the audio engine has stopped");
        }
    }
}

fn next_step(engine: &mut Engine, commands: &Receiver<Command>) -> ControlFlow<()> {
    let command = if engine.is_busy() {
        commands.recv_timeout(BUSY_INTERVAL)
    } else if engine.is_loaded() {
        commands.recv_timeout(PAUSED_INTERVAL)
    } else {
        commands.recv().map_err(RecvTimeoutError::from)
    };
    match command {
        Ok(command) => {
            run(engine, command);
            for command in commands.try_iter() {
                run(engine, command);
            }
        }
        Err(RecvTimeoutError::Timeout) => {}
        Err(RecvTimeoutError::Disconnected) => return ControlFlow::Break(()),
    }
    engine.tick();
    ControlFlow::Continue(())
}

fn run(engine: &mut Engine, command: Command) {
    match command {
        Command::Load {
            item,
            start_seconds,
            starts,
        } => engine.load(item, start_seconds, starts),
        Command::SetNext(item) => engine.set_next(item),
        Command::SetPlaying(is_playing) => engine.set_playing(is_playing),
        Command::Seek(seconds) => engine.seek(seconds),
        Command::SetVolume(volume) => engine.set_volume(volume),
        Command::Stop => engine.stop(),
    }
}

impl AudioEngine for NativeAudio {
    fn load(&self, item: AudioItem, start_seconds: f64, starts: PlaybackStart) {
        self.send(Command::Load {
            item,
            start_seconds,
            starts,
        });
    }

    fn set_next(&self, item: Option<AudioItem>) {
        self.send(Command::SetNext(item));
    }

    fn play(&self) {
        self.send(Command::SetPlaying(true));
    }

    fn pause(&self) {
        self.send(Command::SetPlaying(false));
    }

    fn seek(&self, seconds: f64) {
        self.send(Command::Seek(seconds));
    }

    fn set_volume(&self, volume: f32) {
        self.send(Command::SetVolume(volume));
    }

    fn stop(&self) {
        self.send(Command::Stop);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stays_quiet_until_something_is_loaded() {
        // Given the real engine, which has not touched the sound card
        let (events, received) = mpsc::channel();
        let audio = NativeAudio::start(move |event| events.send(event).unwrap()).unwrap();

        // When it is asked for things that need a track, and then dropped
        audio.play();
        audio.seek(3.0);
        audio.set_next(None);
        audio.stop();
        drop(audio);

        // Then its thread ends without having reported anything
        assert_eq!(received.recv(), Err(mpsc::RecvError));
    }
}
