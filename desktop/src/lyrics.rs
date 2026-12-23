//! Finds the words of a song: the track's own, then its source's, then LRCLIB when allowed.

mod cache;
pub mod lrc;
mod lrclib;

use std::sync::Arc;

use crate::music::{MusicSource, SourceError, Track};
use crate::platform::fetch::Fetch;
use crate::platform::paths::Paths;
use cache::{Cached, LyricsCache};

/// Whether the listener lets song names go to LRCLIB.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OnlineLyrics {
    Allowed,
    Off,
}

/// Lookups block; run them away from the window.
#[derive(Debug)]
pub struct LyricsFinder {
    fetch: Arc<dyn Fetch>,
    cache: LyricsCache,
}

fn non_empty(text: &str) -> Option<String> {
    let text = text.trim();
    (!text.is_empty()).then(|| text.to_owned())
}

/// What the places asked had to say.
enum Answer {
    Found(String),
    /// Every place asked said there is nothing.
    None,
    /// Some place could not answer, so it is worth asking again.
    Unknown,
}

impl LyricsFinder {
    pub fn new(paths: &Paths, fetch: Arc<dyn Fetch>) -> Self {
        Self {
            fetch,
            cache: LyricsCache::new(paths.cache.join("lyrics")),
        }
    }

    /// Forgets the words of songs that were looked up. Saved songs keep theirs.
    pub fn clear_cache(&self) {
        self.cache.clear();
    }

    /// Plain or LRC lyrics for `track`, or `None`. `source` is the one the track came from.
    pub fn find(
        &self,
        track: &Track,
        source: Option<&dyn MusicSource>,
        online: OnlineLyrics,
    ) -> Option<String> {
        if let Some(own) = track.lyrics.as_deref().and_then(non_empty) {
            return Some(own);
        }
        match self.cache.read(track) {
            Some(Cached::Found(lyrics)) => return Some(lyrics),
            // A miss that never asked LRCLIB says nothing once LRCLIB is allowed.
            Some(Cached::Missing { asked }) if asked == online || online == OnlineLyrics::Off => {
                return None;
            }
            _ => {}
        }
        match self.ask(track, source, online) {
            Answer::Found(lyrics) => {
                self.cache.write(track, &Cached::Found(lyrics.clone()));
                Some(lyrics)
            }
            Answer::None => {
                self.cache.write(track, &Cached::Missing { asked: online });
                None
            }
            Answer::Unknown => None,
        }
    }

    fn ask(&self, track: &Track, source: Option<&dyn MusicSource>, online: OnlineLyrics) -> Answer {
        let mut is_certain = true;
        match source.map(|source| source.lyrics(track)) {
            Some(Ok(Some(text))) => {
                if let Some(lyrics) = non_empty(&text) {
                    return Answer::Found(lyrics);
                }
            }
            Some(Err(error)) if error != SourceError::Unsupported => {
                log::warn!("the source could not give lyrics: {error}");
                is_certain = false;
            }
            _ => {}
        }
        if online == OnlineLyrics::Allowed && !track.title.trim().is_empty() {
            match lrclib::search(self.fetch.as_ref(), track) {
                Ok(Some(lyrics)) => return Answer::Found(lyrics),
                Ok(None) => {}
                Err(error) => {
                    log::warn!("LRCLIB could not be asked: {error}");
                    is_certain = false;
                }
            }
        }
        if is_certain {
            Answer::None
        } else {
            Answer::Unknown
        }
    }
}

#[cfg(test)]
mod tests;
