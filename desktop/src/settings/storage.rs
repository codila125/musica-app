//! What is kept on this computer: saved songs and the playback cache.

use std::sync::Arc;

use crate::downloads::CacheStats;
use crate::preferences::CacheLimit;
use crate::state::State;

const SIZE_UNITS: [&str; 4] = ["B", "KB", "MB", "GB"];
const UNIT_STEP: u64 = 1024;

#[derive(Debug, Default)]
pub struct Storage {
    pub saved_bytes: u64,
    pub cache: CacheStats,
    pub is_clearing: bool,
}

/// `bytes` in the largest unit that keeps the number at one or more.
fn size_parts(bytes: u64) -> (f64, &'static str) {
    let mut value = bytes as f64;
    let mut unit = 0;
    while value >= UNIT_STEP as f64 && unit + 1 < SIZE_UNITS.len() {
        value /= UNIT_STEP as f64;
        unit += 1;
    }
    (value, SIZE_UNITS.get(unit).copied().unwrap_or("B"))
}

pub fn song_count(count: usize) -> String {
    let word = if count == 1 { "song" } else { "songs" };
    format!("{count} {word}")
}

/// Such as `3 songs · 12.5 MB`.
pub fn summary(count: usize, bytes: u64) -> String {
    let (value, unit) = size_parts(bytes);
    let digits = usize::from(unit != "B");
    format!("{} · {value:.digits$} {unit}", song_count(count))
}

pub fn limit_label(limit: CacheLimit) -> String {
    let (value, unit) = size_parts(limit.bytes());
    format!("{value} {unit}")
}

impl State {
    pub fn refresh_storage(&mut self) {
        let downloads = Arc::clone(&self.services.downloads);
        self.executor.run(
            move || (downloads.saved_size_bytes(), downloads.cache_stats()),
            |state, (saved_bytes, cache), _| {
                state.settings.storage.saved_bytes = saved_bytes;
                state.settings.storage.cache = cache;
            },
        );
    }

    pub fn set_cache_limit(&mut self, limit: CacheLimit) {
        self.prefer(|preferences| preferences.cache_limit = limit);
        let downloads = Arc::clone(&self.services.downloads);
        self.executor.run(
            move || downloads.prune(&[], limit.bytes()),
            |state, (), _| state.refresh_storage(),
        );
    }

    pub fn clear_cache(&mut self) {
        self.settings.dialog = None;
        self.settings.storage.is_clearing = true;
        let services = self.services.clone();
        self.executor.run(
            move || {
                services.downloads.clear_cache();
                services.lyrics.clear_cache();
            },
            |state, (), _| {
                state.settings.storage.is_clearing = false;
                state.refresh_storage();
            },
        );
    }

    pub fn set_normalization(&mut self, is_enabled: bool) {
        self.prefer(|preferences| preferences.is_normalization_enabled = is_enabled);
        self.play(|player, _| player.set_normalizing(is_enabled));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::player::test_support::track;
    use crate::state::testing::Bench;

    #[test]
    fn says_sizes_as_the_phone_does() {
        // Given sizes from nothing to the largest limit
        let limits = [CacheLimit::Small, CacheLimit::Medium, CacheLimit::Large];

        // When they are put into words
        let words = (summary(1, 0), summary(2, 1536), limits.map(limit_label));

        // Then they read like the phone's
        assert_eq!(words.0, "1 song · 0 B");
        assert_eq!(words.1, "2 songs · 1.5 KB");
        assert_eq!(words.2, ["64 MB", "256 MB", "1 GB"]);
    }

    #[test]
    fn empties_the_cache_and_counts_it_again() {
        // Given a cached song
        let mut bench = Bench::new();
        bench.serve_audio();
        let cancel = crate::downloads::CancelToken::default();
        let control = crate::downloads::Control::new(&cancel);
        let song = track("a");
        bench
            .state
            .services
            .downloads
            .cache(&song, &control)
            .expect("cached");
        bench.state.refresh_storage();
        bench.settle();
        let before = bench.state.settings.storage.cache.track_count;

        // When the cache is cleared
        bench.state.clear_cache();
        bench.settle();

        // Then nothing is left in it
        assert_eq!(before, 1);
        assert_eq!(bench.state.settings.storage.cache, CacheStats::default());
    }

    #[test]
    fn remembers_the_limit_and_the_volume_switch() {
        // Given the defaults
        let mut bench = Bench::new();

        // When the listener changes both
        bench.state.set_cache_limit(CacheLimit::Large);
        bench.state.set_normalization(false);
        let bench = bench.relaunch();

        // Then the next launch has them
        assert_eq!(bench.state.preferences.cache_limit, CacheLimit::Large);
        assert!(!bench.state.preferences.is_normalization_enabled);
    }
}
