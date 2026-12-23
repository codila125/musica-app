//! Shows what plays in the system's own controls and takes commands from there: Now Playing and the
//! media keys on macOS, every MPRIS client on Linux.

mod clock;
mod session_bus;

use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};
use std::{fmt, mem};

use souvlaki::{
    MediaControlEvent, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig, SeekDirection,
};

use self::clock::Clock;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum MediaCommand {
    Play,
    Pause,
    Toggle,
    Next,
    Previous,
    /// Seconds into the track.
    SeekTo(f64),
    /// Bring the window to the front.
    Raise,
    Quit,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct NowPlaying {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    /// A cover on this computer. Never an address: those carry logins, and any program can read
    /// what is shown here.
    pub artwork: Option<PathBuf>,
    pub duration: Option<f64>,
    pub position: f64,
    pub is_playing: bool,
}

#[derive(Debug)]
pub struct MediaControlsError(String);

impl fmt::Display for MediaControlsError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "no system media controls: {}", self.0)
    }
}

impl From<souvlaki::Error> for MediaControlsError {
    fn from(error: souvlaki::Error) -> Self {
        Self(error.to_string())
    }
}

/// Create, update and drop it on the main thread, once the app's window exists.
#[derive(Debug)]
pub struct MediaControls {
    controls: souvlaki::MediaControls,
    clock: Arc<Mutex<Clock>>,
    shown: Option<NowPlaying>,
}

impl MediaControls {
    /// `on_command` runs on the main thread on macOS and on another one on Linux, so it should only
    /// pass the command on.
    pub fn start(
        on_command: impl Fn(MediaCommand) + Send + 'static,
    ) -> Result<Self, MediaControlsError> {
        // Without a session bus souvlaki panics on a thread of its own.
        if cfg!(target_os = "linux") && !session_bus::is_reachable(|name| std::env::var_os(name)) {
            return Err(MediaControlsError("no session bus".to_owned()));
        }
        let mut controls = souvlaki::MediaControls::new(PlatformConfig {
            display_name: "Musica",
            dbus_name: "musica",
            hwnd: None,
        })?;
        let clock = Arc::new(Mutex::new(Clock::default()));
        let position = Arc::clone(&clock);
        controls.attach(move |event| {
            let now = position
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .at(Instant::now());
            if let Some(command) = command_for(&event, now) {
                on_command(command);
            }
        })?;
        Ok(Self {
            controls,
            clock,
            shown: None,
        })
    }

    /// Cheap to call with every position the player reports: only changes reach the system.
    pub fn update(&mut self, now: &NowPlaying) -> Result<(), MediaControlsError> {
        let is_new_track = self
            .shown
            .as_ref()
            .is_none_or(|shown| !has_same_track(shown, now));
        let is_news = self
            .clock
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .set(now.position, now.is_playing, Instant::now());
        if is_new_track {
            let artwork = now.artwork.as_deref().map(file_address);
            self.controls.set_metadata(MediaMetadata {
                title: Some(&now.title),
                artist: now.artist.as_deref(),
                album: now.album.as_deref(),
                cover_url: artwork.as_deref(),
                duration: now.duration.and_then(to_duration),
            })?;
            self.shown = Some(now.clone());
        }
        // On macOS a new track has no position until it is sent again.
        if is_new_track || is_news {
            let progress = to_duration(now.position).map(MediaPosition);
            self.controls.set_playback(if now.is_playing {
                MediaPlayback::Playing { progress }
            } else {
                MediaPlayback::Paused { progress }
            })?;
        }
        Ok(())
    }

    /// Takes the track off the controls, when nothing is loaded any more.
    pub fn clear(&mut self) -> Result<(), MediaControlsError> {
        if mem::take(&mut self.shown).is_none() {
            return Ok(());
        }
        self.controls.set_metadata(MediaMetadata::default())?;
        Ok(self.controls.set_playback(MediaPlayback::Stopped)?)
    }
}

fn has_same_track(shown: &NowPlaying, now: &NowPlaying) -> bool {
    let without_time = |track: &NowPlaying| NowPlaying {
        position: 0.0,
        is_playing: false,
        ..track.clone()
    };
    without_time(shown) == without_time(now)
}

fn to_duration(seconds: f64) -> Option<Duration> {
    let duration = Duration::try_from_secs_f64(seconds.max(0.0)).ok()?;
    // MPRIS counts microseconds in 64 bits, and souvlaki panics on more.
    i64::try_from(duration.as_micros())
        .is_ok()
        .then_some(duration)
}

/// The system can ask for more than Musica does; the rest is left out.
fn command_for(event: &MediaControlEvent, position: f64) -> Option<MediaCommand> {
    Some(match event {
        MediaControlEvent::Play => MediaCommand::Play,
        MediaControlEvent::Pause | MediaControlEvent::Stop => MediaCommand::Pause,
        MediaControlEvent::Toggle => MediaCommand::Toggle,
        MediaControlEvent::Next => MediaCommand::Next,
        MediaControlEvent::Previous => MediaCommand::Previous,
        MediaControlEvent::SetPosition(MediaPosition(to)) => MediaCommand::SeekTo(to.as_secs_f64()),
        MediaControlEvent::SeekBy(SeekDirection::Forward, by) => {
            MediaCommand::SeekTo(position + by.as_secs_f64())
        }
        MediaControlEvent::SeekBy(SeekDirection::Backward, by) => {
            MediaCommand::SeekTo((position - by.as_secs_f64()).max(0.0))
        }
        MediaControlEvent::Raise => MediaCommand::Raise,
        MediaControlEvent::Quit => MediaCommand::Quit,
        _ => return None,
    })
}

fn file_address(path: &Path) -> String {
    let mut address = "file://".to_owned();
    for &byte in path.as_os_str().as_bytes() {
        if byte.is_ascii_alphanumeric() || b"/-._~".contains(&byte) {
            address.push(char::from(byte));
        } else {
            let digit = |value: u8| char::from_digit(value.into(), 16);
            address.push('%');
            address.extend([byte >> 4, byte & 15].into_iter().filter_map(digit));
        }
    }
    address
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turns_the_system_s_requests_into_commands() {
        // Given a track at 20 seconds
        let position = 20.0;
        let by = Duration::from_secs(30);

        // When the system asks for things
        let commands = [
            MediaControlEvent::Toggle,
            MediaControlEvent::Stop,
            MediaControlEvent::SetPosition(MediaPosition(Duration::from_millis(1_500))),
            MediaControlEvent::SeekBy(SeekDirection::Forward, by),
            MediaControlEvent::SeekBy(SeekDirection::Backward, by),
            MediaControlEvent::SetVolume(0.5),
        ]
        .map(|event| command_for(&event, position));

        // Then each becomes one of ours, never before the start, and unknown ones do nothing
        assert_eq!(
            commands,
            [
                Some(MediaCommand::Toggle),
                Some(MediaCommand::Pause),
                Some(MediaCommand::SeekTo(1.5)),
                Some(MediaCommand::SeekTo(50.0)),
                Some(MediaCommand::SeekTo(0.0)),
                None,
            ]
        );
    }

    #[test]
    fn leaves_out_a_length_the_system_cannot_count() {
        // Given a usual length, and an absurd one from a broken server
        let lengths = [215.0, 1.8e16];

        // When they are handed to the system
        let shown = lengths.map(to_duration);

        // Then only the usual one is
        assert_eq!(shown, [Some(Duration::from_secs(215)), None]);
    }

    #[test]
    fn writes_the_address_of_a_cover() {
        // Given a cover in a folder with spaces and accents
        let path = Path::new("/Users/me/Library/Été 1/50%.jpg");

        // When its address is written
        let address = file_address(path);

        // Then every special character is escaped
        assert_eq!(
            address,
            "file:///Users/me/Library/%c3%89t%c3%a9%201/50%25.jpg"
        );
    }

    #[test]
    fn sees_the_same_track_while_only_time_passes() {
        // Given a playing track
        let shown = NowPlaying {
            title: "Song".to_owned(),
            ..NowPlaying::default()
        };

        // When it goes on, and when its cover arrives
        let later = NowPlaying {
            position: 9.0,
            is_playing: true,
            ..shown.clone()
        };
        let with_cover = NowPlaying {
            artwork: Some("/a.jpg".into()),
            ..later.clone()
        };

        // Then only the cover is worth sending the track again
        assert!(has_same_track(&shown, &later));
        assert!(!has_same_track(&later, &with_cover));
    }
}
