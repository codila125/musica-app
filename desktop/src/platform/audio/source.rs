//! Opens the address of a track, on this computer or on a server.

use std::fs::File;
use std::io::{ErrorKind, Seek};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use symphonia::core::io::MediaSource;

use super::PlaybackFailure;
use super::decoder::Reach;
use super::download::Download;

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

/// Opens a file from its start, through `kept` when it was open before.
pub fn open_file(kept: Option<&File>, path: &Path) -> Result<File, PlaybackFailure> {
    let opened = kept.map_or_else(|| File::open(path), File::try_clone);
    let rewound = opened.and_then(|mut file| file.rewind().map(|()| file));
    rewound.map_err(|error| {
        log::warn!("cannot open a file to play: {}", error.kind());
        match error.kind() {
            ErrorKind::NotFound | ErrorKind::PermissionDenied => PlaybackFailure::Unplayable,
            _ => PlaybackFailure::Unreachable,
        }
    })
}

pub fn open_stream(address: &str, signals: &Arc<Signals>) -> Result<Source, PlaybackFailure> {
    let download = Download::start(address, Arc::clone(signals))?;
    Ok((Box::new(download), Reach::Remote))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_that_a_missing_file_cannot_be_played() {
        // Given a file that does not exist
        let path = Path::new("/no/such/folder/song.mp3");

        // When it is opened
        let failure = open_file(None, path).err();

        // Then trying the same address again would not help
        assert_eq!(failure, Some(PlaybackFailure::Unplayable));
    }
}
