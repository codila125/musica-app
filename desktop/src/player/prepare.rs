//! Which upcoming song is worth fetching before it is needed.

use crate::music::Track;
use crate::preferences::CacheLimit;

/// One song may take a quarter of the cache, so preparing it never empties the rest.
const CACHE_SHARE: u64 = 4;
/// Compressed audio at 320 kbps, lossless at CD quality.
const COMPRESSED_BYTES_PER_MILLISECOND: u64 = 40;
const LOSSLESS_BYTES_PER_MILLISECOND: u64 = 176;
const LOSSLESS_FORMATS: [&str; 5] = ["FLAC", "WAV", "AIFF", "ALAC", "DSF"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PreparePolicy {
    /// Whether the listener lets the next song be fetched early.
    pub is_allowed: bool,
    pub cache_limit_bytes: u64,
}

/// Whether to fetch `track`, which would play from `address`, before its turn.
pub fn is_worth_preparing(track: &Track, address: &str, policy: PreparePolicy) -> bool {
    let is_remote = address.starts_with("http://") || address.starts_with("https://");
    policy.is_allowed
        && is_remote
        && track.duration_ms > 0
        && fits_in_cache(track, policy.cache_limit_bytes)
}

/// Lossless songs are too large for the default cache, so they wait for a larger one.
fn fits_in_cache(track: &Track, cache_limit_bytes: u64) -> bool {
    let is_lossless = track.format.as_ref().is_some_and(|format| {
        LOSSLESS_FORMATS
            .iter()
            .any(|lossless| lossless.eq_ignore_ascii_case(format))
    });
    if is_lossless && cache_limit_bytes <= CacheLimit::Small.bytes() {
        return false;
    }
    let bytes_per_millisecond = if is_lossless {
        LOSSLESS_BYTES_PER_MILLISECOND
    } else {
        COMPRESSED_BYTES_PER_MILLISECOND
    };
    track.duration_ms.saturating_mul(bytes_per_millisecond) <= cache_limit_bytes / CACHE_SHARE
}

#[cfg(test)]
mod tests {
    use super::*;

    const DEFAULT_POLICY: PreparePolicy = PreparePolicy {
        is_allowed: true,
        cache_limit_bytes: CacheLimit::Small.bytes(),
    };
    const LARGE_CACHE: PreparePolicy = PreparePolicy {
        is_allowed: true,
        cache_limit_bytes: CacheLimit::Medium.bytes(),
    };
    const REMOTE: &str = "https://host/next.mp3";

    fn track(duration_ms: u64, format: Option<&str>) -> Track {
        Track {
            duration_ms,
            format: format.map(str::to_owned),
            ..Track::default()
        }
    }

    #[test]
    fn prepares_an_affordable_remote_song() {
        // Given a four-minute compressed song on a server
        let next = track(240_000, Some("MP3"));

        // When it is judged with the default cache
        let is_worth = is_worth_preparing(&next, REMOTE, DEFAULT_POLICY);

        // Then it is fetched early
        assert!(is_worth);
    }

    #[test]
    fn skips_a_song_that_is_already_a_file() {
        // Given a song that plays from this computer
        let next = track(240_000, None);

        // When it is judged
        let is_worth = is_worth_preparing(&next, "file:///music/b.mp3", DEFAULT_POLICY);

        // Then there is nothing to fetch
        assert!(!is_worth);
    }

    #[test]
    fn fetches_nothing_when_the_listener_turned_it_off() {
        // Given a policy that does not allow it
        let policy = PreparePolicy {
            is_allowed: false,
            ..DEFAULT_POLICY
        };

        // When a remote song is judged
        let is_worth = is_worth_preparing(&track(240_000, None), REMOTE, policy);

        // Then it is left to stream
        assert!(!is_worth);
    }

    #[test]
    fn skips_a_song_of_unknown_length() {
        // Given a song without a length
        let next = track(0, None);

        // When it is judged
        let is_worth = is_worth_preparing(&next, REMOTE, DEFAULT_POLICY);

        // Then its size cannot be guessed, so it is left to stream
        assert!(!is_worth);
    }

    #[test]
    fn skips_lossless_and_oversized_songs_with_the_default_cache() {
        // Given a short lossless song and an hour of compressed audio
        let lossless = track(1_000, Some("flac"));
        let long = track(3_600_000, None);

        // When they are judged
        let judged =
            [&lossless, &long].map(|next| is_worth_preparing(next, REMOTE, DEFAULT_POLICY));

        // Then neither is fetched early
        assert_eq!(judged, [false, false]);
    }

    #[test]
    fn prepares_a_lossless_song_that_fits_a_larger_cache() {
        // Given a four-minute lossless song
        let next = track(240_000, Some("FLAC"));

        // When it is judged with a 256 MB cache
        let is_worth = is_worth_preparing(&next, REMOTE, LARGE_CACHE);

        // Then it is fetched early
        assert!(is_worth);
    }

    #[test]
    fn streams_a_lossless_song_that_would_crowd_out_the_cache() {
        // Given a half-hour lossless recording
        let next = track(1_800_000, Some("FLAC"));

        // When it is judged with a 256 MB cache
        let is_worth = is_worth_preparing(&next, REMOTE, LARGE_CACHE);

        // Then it is left to stream
        assert!(!is_worth);
    }
}
