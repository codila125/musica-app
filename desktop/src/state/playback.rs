//! The player inside the app: what it asks for is saved, reported and prepared here.

use std::fmt;
use std::sync::Arc;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::downloads::prefetch::{PrefetchJob, Prefetcher};
use crate::downloads::{Control, DownloadError, Downloads};
use crate::music::Track;
use crate::platform::audio::{AudioEngine, AudioEvent};
use crate::platform::paths::file_uri;
use crate::platform::random;
use crate::player::prepare::PreparePolicy;
use crate::player::shuffle::{PickIndex, seeded_picker};
use crate::player::{PlaybackMode, Player, PlayerParts, QueueOrigin, QueueSource};
use crate::preferences::Preferences;
use crate::state::State;
use crate::state::services::Services;

pub struct Playback {
    player: Player,
    prefetcher: Prefetcher,
    /// For queues made outside the player, such as shuffled playlists.
    pub pick_index: PickIndex,
    prepared_for: Option<(String, Option<String>)>,
}

impl fmt::Debug for Playback {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.player.fmt(formatter)
    }
}

fn picker() -> PickIndex {
    let seed = random::bytes().unwrap_or_else(|error| {
        log::warn!("no randomness from the system, using the clock: {error}");
        now_ms().to_le_bytes()
    });
    seeded_picker(u64::from_le_bytes(seed))
}

/// Unix milliseconds.
fn now_ms() -> u64 {
    let elapsed = SystemTime::now().duration_since(UNIX_EPOCH);
    elapsed.map_or(0, |elapsed| {
        u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX)
    })
}

fn address_of(downloads: &Downloads, track: &Track) -> String {
    let file = downloads.local_file(track);
    file.map_or_else(|| track.uri.clone(), |file| file_uri(&file))
}

impl Playback {
    pub fn new(services: &Services, engine: Arc<dyn AudioEngine>) -> Self {
        let downloads = Arc::clone(&services.downloads);
        Self {
            player: Player::new(PlayerParts {
                engine,
                resolve_address: Box::new(move |track| address_of(&downloads, track)),
                pick_index: picker(),
            }),
            prefetcher: Prefetcher::default(),
            pick_index: picker(),
            prepared_for: None,
        }
    }

    /// What pages read. Change it through [`State::play`].
    pub const fn player(&self) -> &Player {
        &self.player
    }

    pub fn adopt(&mut self, preferences: &Preferences) {
        self.player.set_volume(preferences.volume);
        self.player
            .set_normalizing(preferences.is_normalization_enabled);
        if let Some(session) = preferences.playback_session.clone() {
            self.player.restore_session(session, Instant::now());
        }
    }

    /// A change that needs nothing saved or prepared after it.
    pub fn act(&mut self, change: impl FnOnce(&mut Player)) {
        change(&mut self.player);
    }
}

impl State {
    /// The one way pages change the player: whatever follows from the change is taken care of.
    pub fn play<T>(&mut self, act: impl FnOnce(&mut Player, Instant) -> T) -> T {
        let answer = act(&mut self.playback.player, Instant::now());
        self.follow_player();
        answer
    }

    /// Takes in what the audio engine reports.
    pub fn hear(&mut self, event: AudioEvent) {
        self.play(|player, now| {
            player.handle(event, now);
            // The window's clock stops with the window, but a sleep timer must still end.
            player.tick(now);
        });
    }

    /// Hands a page's songs to the player. Call when the page opens and whenever they change.
    pub fn register_queue(&mut self, origin: QueueOrigin, tracks: Vec<Track>) {
        let mode = self.playback_mode(&origin);
        let source = QueueSource {
            origin,
            tracks,
            mode,
        };
        self.play(|player, now| player.register_queue(source, now));
    }

    /// The saved mode for a page: downloads have their own.
    pub fn playback_mode(&self, origin: &QueueOrigin) -> PlaybackMode {
        if *origin == QueueOrigin::Downloads {
            self.preferences.playback_mode_offline
        } else {
            self.preferences.playback_mode_online
        }
    }

    /// What the mode button does, for the queue that plays.
    pub fn cycle_playback_mode(&mut self) {
        let Some(origin) = self.playback.player.origin().cloned() else {
            return;
        };
        let mode = self.playback.player.mode().cycled();
        self.prefer(|preferences| {
            if origin == QueueOrigin::Downloads {
                preferences.playback_mode_offline = mode;
            } else {
                preferences.playback_mode_online = mode;
            }
        });
        self.library.random.leave_mode();
        self.play(|player, _| player.set_mode(&origin, mode));
    }

    /// Changes the volume while the listener drags. [`Self::keep_volume`] saves it.
    pub fn set_volume(&mut self, volume: f32) {
        self.playback.act(|player| player.set_volume(volume));
    }

    pub fn keep_volume(&mut self) {
        let volume = self.playback.player.volume();
        self.prefer(|preferences| preferences.volume = volume);
    }

    /// Downloads play on when the source changes; anything else came from the one before.
    pub fn stop_for_new_source(&mut self) {
        let plays_downloads = self.playback.player.origin() == Some(&QueueOrigin::Downloads);
        if !plays_downloads {
            self.play(|player, _| player.change_source(&QueueOrigin::Downloads));
        }
    }

    /// Writes down where playback is. Blocks, so call it only when the app quits.
    pub fn save_session_now(&mut self) {
        if let Some(session) = self.playback.player.session(Instant::now()) {
            self.preferences.playback_session = Some(session);
            self.services.preferences.keep(&self.preferences);
            self.services.preferences.write();
        }
    }

    /// Saves the session, reports plays and prepares the next song, as the player asks.
    fn follow_player(&mut self) {
        if let Some(session) = self.playback.player.take_session_to_save() {
            self.prefer(|preferences| preferences.playback_session = Some(session));
        }
        for track in self.playback.player.take_heard_tracks() {
            self.report_play(&track);
        }
        self.keep_shuffling();
        self.prepare_next();
        self.follow_system();
    }

    fn report_play(&self, track: &Track) {
        let Some(source) = self.source_of(track) else {
            return;
        };
        let id = track.id.clone();
        self.executor.run(
            move || source.report_play(&id, now_ms()),
            |_, reported, _| {
                if let Err(error) = reported {
                    log::warn!("a play was not reported: {error}");
                }
            },
        );
    }

    const fn prepare_policy(&self) -> PreparePolicy {
        PreparePolicy {
            is_allowed: self.preferences.is_prefetch_enabled,
            cache_limit_bytes: self.preferences.cache_limit.bytes(),
        }
    }

    /// Fetches the next song ahead of time. Cheap while neither song changed.
    fn prepare_next(&mut self) {
        let player = &self.playback.player;
        let current = player.current_track().cloned();
        let next = player.track_to_prepare(self.prepare_policy()).cloned();
        let songs = current.as_ref().map(|current| {
            let next = next.as_ref().map(|next| next.id.clone());
            (current.id.clone(), next)
        });
        if songs == self.playback.prepared_for {
            return;
        }
        self.playback.prepared_for = songs;
        let downloads = Arc::clone(&self.services.downloads);
        downloads.mark_active(current.as_deref());
        let ahead: Vec<Track> = next.iter().map(|next| Track::clone(next)).collect();
        let jobs = self
            .playback
            .prefetcher
            .update(current.as_deref(), &ahead, |track| {
                downloads.local_file(track).is_some()
            });
        self.start_preparing(jobs);
    }

    fn start_preparing(&self, jobs: Vec<PrefetchJob>) {
        for PrefetchJob { track, cancel } in jobs {
            let downloads = Arc::clone(&self.services.downloads);
            let keep = self.playback.prefetcher.keep().to_vec();
            let limit = self.preferences.cache_limit.bytes();
            let wanted = track.clone();
            let work = move || {
                let cached = downloads.cache(&wanted, &Control::new(&cancel));
                downloads.prune(&keep, limit);
                cached
            };
            self.executor.run(work, move |state, cached, _| {
                state.finish_preparing(&track, cached.err());
            });
        }
    }

    fn finish_preparing(&mut self, track: &Track, failure: Option<DownloadError>) {
        if let Some(error) = failure {
            log::debug!("the next song was not prepared: {error}");
        }
        let downloads = Arc::clone(&self.services.downloads);
        let jobs = self
            .playback
            .prefetcher
            .finished(track, |track| downloads.local_file(track).is_some());
        self.playback.act(Player::refresh_next);
        self.start_preparing(jobs);
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use crate::music::SourceKind;
    use crate::platform::audio::AudioEvent;
    use crate::player::test_support::{track, tracks};
    use crate::player::{PlaybackMode, PlaybackSession, QueueOrigin};
    use crate::sleep_timer::SleepChoice;
    use crate::state::testing::{Bench, FakeSource, jellyfin};

    const SONGS: QueueOrigin = QueueOrigin::Songs(SourceKind::Jellyfin);

    /// A bench where song "a" of "a", "b" and "c" plays.
    fn playing() -> Bench {
        let mut bench = Bench::with_source(FakeSource::default());
        bench.state.register_queue(SONGS, tracks(&["a", "b", "c"]));
        bench
            .state
            .play(|player, now| player.toggle_track(&track("a"), &SONGS, now));
        bench.settle();
        bench
    }

    #[test]
    fn plays_the_next_song_from_the_copy_prepared_ahead() {
        // Given a server with the next song
        let mut bench = Bench::with_source(FakeSource::default());
        bench.serve_audio();
        bench.state.register_queue(SONGS, tracks(&["a", "b"]));

        // When the first song plays
        bench
            .state
            .play(|player, now| player.toggle_track(&track("a"), &SONGS, now));
        bench.settle();

        // Then the engine is given a file for the second one
        let next = bench.engine.next_uri().unwrap();
        assert!(next.starts_with("file://"), "not a file");
    }

    #[test]
    fn brings_the_song_back_after_a_relaunch() {
        // Given a song that plays
        let mut bench = playing();
        bench.state.save_session_now();

        // When the app is launched again and its page has loaded
        let mut bench = bench.relaunch();
        bench.state.register_queue(SONGS, tracks(&["a", "b", "c"]));

        // Then the song is back, paused
        let player = bench.state.playback.player();
        assert_eq!(player.current_track().unwrap().id, "a");
        assert!(!player.is_playing());
    }

    #[test]
    fn brings_back_a_song_that_is_not_on_the_first_page() {
        // Given a song far down in a library that played last
        let songs: Vec<_> = (0..60).map(|index| track(&format!("s{index}"))).collect();
        let mut bench = Bench::new();
        let session = PlaybackSession {
            origin: SONGS,
            track_id: "s55".to_owned(),
            position_seconds: 3.0,
        };
        bench
            .state
            .prefer(|preferences| preferences.playback_session = Some(session));

        // When the app is launched again
        let mut bench = bench.relaunch_with(FakeSource::with_songs(songs));
        bench.state.restore_queue();
        bench.settle();

        // Then the song is back, paused, with the first page behind it
        let player = bench.state.playback.player();
        assert_eq!(player.current_track().unwrap().id, "s55");
        assert!(!player.is_playing());
        assert_eq!(player.upcoming()[0].id, "s0");
    }

    #[test]
    fn keeps_a_mode_of_its_own_for_downloads() {
        // Given a song of the library that plays
        let mut bench = playing();

        // When its mode is changed
        bench.state.cycle_playback_mode();

        // Then other library pages follow and downloads do not
        let modes = [SONGS, QueueOrigin::Downloads].map(|page| bench.state.playback_mode(&page));
        assert_eq!(modes, [PlaybackMode::Shuffle, PlaybackMode::Normal]);
    }

    #[test]
    fn stops_when_another_source_is_opened() {
        // Given a song that plays
        let mut bench = playing();

        // When the listener signs in to another server
        bench.state.add_server(jellyfin());

        // Then the song is gone
        assert!(bench.state.playback.player().current_track().is_none());
    }

    #[test]
    fn ends_the_sleep_timer_without_a_window() {
        // Given a sleep timer that is over
        let mut bench = playing();
        bench.state.play(|player, now| {
            let long_ago = now.checked_sub(Duration::from_hours(2)).unwrap_or(now);
            player.start_sleep_timer(SleepChoice::Minutes(15), long_ago);
        });

        // When only the engine reports
        bench.state.hear(AudioEvent::Position {
            seconds: 1.0,
            duration: Some(180.0),
        });

        // Then the song is paused
        assert!(!bench.state.playback.player().is_playing());
    }

    #[test]
    fn follows_the_engine_to_the_next_song() {
        // Given a song that plays with another behind it
        let mut bench = playing();

        // When the engine moves on by itself
        bench.state.hear(AudioEvent::Advanced {
            track_id: "b".to_owned(),
        });

        // Then the window shows the next song
        let current = bench.state.playback.player().current_track();
        assert_eq!(current.unwrap().id, "b");
    }
}
