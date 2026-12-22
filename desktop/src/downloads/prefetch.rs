//! Which upcoming tracks to fetch ahead. The player runs each job away from the window:
//! `downloads.cache(&job.track, &Control::new(&job.cancel))`, then calls `finished`.

use std::collections::BTreeMap;

use super::CancelToken;
use super::key::storage_key;
use crate::music::Track;

const MAX_PREFETCH_DOWNLOADS: usize = 2;

#[derive(Clone, Debug)]
pub struct PrefetchJob {
    pub track: Track,
    pub cancel: CancelToken,
}

#[derive(Debug, Default)]
pub struct Prefetcher {
    running: BTreeMap<String, CancelToken>,
    pending: Vec<Track>,
    keep: Vec<Track>,
}

impl Prefetcher {
    /// Replaces what is wanted and answers with the jobs to start now.
    /// `is_local` says which tracks need no fetching.
    pub fn update(
        &mut self,
        current: Option<&Track>,
        ahead: &[Track],
        is_local: impl Fn(&Track) -> bool,
    ) -> Vec<PrefetchJob> {
        self.keep = current
            .into_iter()
            .chain(current.iter().flat_map(|_| ahead))
            .cloned()
            .collect();
        let wanted: Vec<String> = ahead.iter().map(storage_key).collect();
        for (key, cancel) in &self.running {
            if !wanted.contains(key) {
                cancel.cancel();
            }
        }
        self.pending = ahead
            .iter()
            .filter(|track| {
                let running = self.running.get(&storage_key(track));
                running.is_none_or(CancelToken::is_cancelled)
            })
            .cloned()
            .collect();
        self.drain(is_local)
    }

    /// Call when the job for `track` ends, however it ended.
    pub fn finished(
        &mut self,
        track: &Track,
        is_local: impl Fn(&Track) -> bool,
    ) -> Vec<PrefetchJob> {
        self.running.remove(&storage_key(track));
        self.drain(is_local)
    }

    /// The tracks to hand to `Downloads::prune`.
    pub fn keep(&self) -> &[Track] {
        &self.keep
    }

    fn drain(&mut self, is_local: impl Fn(&Track) -> bool) -> Vec<PrefetchJob> {
        let mut jobs = Vec::new();
        let mut waiting = Vec::new();
        for track in std::mem::take(&mut self.pending) {
            let key = storage_key(&track);
            if self.running.len() >= MAX_PREFETCH_DOWNLOADS || self.running.contains_key(&key) {
                waiting.push(track);
            } else if !is_local(&track) {
                let cancel = CancelToken::default();
                self.running.insert(key, cancel.clone());
                jobs.push(PrefetchJob { track, cancel });
            }
        }
        self.pending = waiting;
        jobs
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_track(id: &str) -> Track {
        Track {
            id: id.to_owned(),
            uri: format!("https://example.com/{id}.mp3"),
            ..Track::default()
        }
    }

    fn make_tracks(ids: &[&str]) -> Vec<Track> {
        ids.iter().map(|id| make_track(id)).collect()
    }

    fn ids(jobs: &[PrefetchJob]) -> Vec<&str> {
        jobs.iter().map(|job| job.track.id.as_str()).collect()
    }

    const fn none_local(_: &Track) -> bool {
        false
    }

    #[test]
    fn starts_two_at_a_time() {
        // Given three upcoming tracks
        let mut prefetcher = Prefetcher::default();
        let current = make_track("current");

        // When they are wanted
        let jobs = prefetcher.update(Some(&current), &make_tracks(&["a", "b", "c"]), none_local);

        // Then two start and all four are kept in the cache
        assert_eq!(ids(&jobs), ["a", "b"]);
        assert_eq!(prefetcher.keep().len(), 4);
    }

    #[test]
    fn replaces_obsolete_work_after_a_skip() {
        // Given two jobs running and one waiting
        let mut prefetcher = Prefetcher::default();
        let current = make_track("current");
        let first = prefetcher.update(Some(&current), &make_tracks(&["a", "b", "c"]), none_local);

        // When playback skips elsewhere and the old jobs end
        let skipped = prefetcher.update(Some(&current), &make_tracks(&["d", "e"]), none_local);
        let next = prefetcher.finished(&make_track("a"), none_local);

        // Then the old ones are cancelled and the queued one never starts
        assert!(first.iter().all(|job| job.cancel.is_cancelled()));
        assert_eq!(skipped.len(), 0);
        assert_eq!(ids(&next), ["d"]);
    }

    #[test]
    fn restarts_a_cancelled_track_that_is_wanted_again() {
        // Given a job cancelled by a skip
        let mut prefetcher = Prefetcher::default();
        let current = make_track("current");
        prefetcher.update(Some(&current), &make_tracks(&["a"]), none_local);
        prefetcher.update(Some(&current), &make_tracks(&["b"]), none_local);

        // When the listener returns before it has ended
        prefetcher.update(Some(&current), &make_tracks(&["a"]), none_local);
        let jobs = prefetcher.finished(&make_track("a"), none_local);

        // Then it starts again
        assert_eq!(ids(&jobs), ["a"]);
        assert!(jobs.iter().all(|job| !job.cancel.is_cancelled()));
    }

    #[test]
    fn skips_tracks_already_on_this_computer() {
        // Given one upcoming track that is already here
        let mut prefetcher = Prefetcher::default();
        let current = make_track("current");

        // When the queue is wanted
        let jobs = prefetcher.update(Some(&current), &make_tracks(&["a", "b"]), |track| {
            track.id == "a"
        });

        // Then only the other is fetched
        assert_eq!(ids(&jobs), ["b"]);
    }

    #[test]
    fn cancels_everything_when_playback_stops() {
        // Given a running job
        let mut prefetcher = Prefetcher::default();
        let jobs = prefetcher.update(Some(&make_track("c")), &make_tracks(&["a"]), none_local);

        // When playback stops
        prefetcher.update(None, &[], none_local);

        // Then the job is cancelled and nothing is kept
        assert!(jobs.iter().all(|job| job.cancel.is_cancelled()));
        assert_eq!(prefetcher.keep().len(), 0);
    }
}
