//! Opens the address of a track, on this computer or on a server.

use std::fs::File;
use std::io::ErrorKind;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use symphonia::core::io::MediaSource;

use super::PlaybackFailure;
use super::decoder::Reach;
use super::download::Download;
use crate::platform::paths::file_path;

/// What a thread that waits for bytes and the engine tell each other.
#[derive(Debug, Default)]
pub struct Signals {
    /// Stop waiting: another position is wanted, or nothing at all.
    pub is_interrupted: AtomicBool,
    /// The server went quiet, and trying again did not help.
    pub is_unreachable: AtomicBool,
}

impl Signals {
    pub fn is_interrupted(&self) -> bool {
        self.is_interrupted.load(Ordering::Acquire)
    }

    pub fn is_unreachable(&self) -> bool {
        self.is_unreachable.load(Ordering::Acquire)
    }
}

/// The bytes of a track, and how costly it is to read them all.
pub type Source = (Box<dyn MediaSource>, Reach);

pub fn open(address: &str, signals: &Arc<Signals>) -> Result<Source, PlaybackFailure> {
    if let Some(path) = file_path(address) {
        let file = File::open(path).map_err(|error| {
            log::warn!("cannot open a file to play: {}", error.kind());
            match error.kind() {
                ErrorKind::NotFound | ErrorKind::PermissionDenied => PlaybackFailure::Unplayable,
                _ => PlaybackFailure::Unreachable,
            }
        })?;
        return Ok((Box::new(file), Reach::Local));
    }
    let download = Download::start(address, Arc::clone(signals))?;
    Ok((Box::new(download), Reach::Remote))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_that_a_missing_file_cannot_be_played() {
        // Given the address of a file that does not exist
        let address = "file:///no/such/folder/song.mp3";

        // When it is opened
        let failure = open(address, &Arc::default()).err();

        // Then trying the same address again would not help
        assert_eq!(failure, Some(PlaybackFailure::Unplayable));
    }
}
