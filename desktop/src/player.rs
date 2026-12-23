//! Everything playback decides, without a window and without sound: what plays, what follows,
//! how loud, when it stops, and what is worth remembering. The audio engine does as it is told.

pub mod origin;
pub mod playhead;
pub mod prepare;
pub mod queue;
pub mod random_queue;
pub mod session;
pub mod shuffle;
#[cfg(test)]
pub mod test_support;
mod transport;
pub mod volume;

use std::collections::HashMap;
use std::fmt;
use std::sync::Arc;
use std::time::Instant;

pub use origin::QueueOrigin;
pub use playhead::Progress;
pub use queue::PlaybackMode;
pub use session::PlaybackSession;
pub use transport::PlaybackStatus;

use crate::music::Track;
use crate::platform::audio::{AudioEngine, AudioItem, PlaybackFailure, PlaybackStart};
use crate::play_reports::ListenTracker;
use crate::sleep_timer::{SleepChoice, SleepTimer};
use prepare::PreparePolicy;
use queue::Queue;
use session::SessionKeeper;
use shuffle::PickIndex;
use transport::Current;
use volume::{VolumeLevels, output_volume};

/// Finds where a track plays from: its downloaded copy when there is one, else its stream.
pub type ResolveAddress = Box<dyn Fn(&Track) -> String + Send>;

/// The outside world, as the player needs it.
pub struct PlayerParts {
    pub engine: Arc<dyn AudioEngine>,
    pub resolve_address: ResolveAddress,
    pub pick_index: PickIndex,
}

impl fmt::Debug for PlayerParts {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("PlayerParts")
            .finish_non_exhaustive()
    }
}

/// The songs a page shows, in its order.
#[derive(Clone, Debug)]
pub struct QueueSource {
    pub origin: QueueOrigin,
    pub tracks: Vec<Track>,
    pub mode: PlaybackMode,
}

/// What the engine was told to play after the current item.
#[derive(Debug, Default)]
struct Lineup {
    next: Option<(Arc<Track>, AudioItem)>,
    /// Everything offered as next since the last load. The engine may have moved on to an
    /// earlier offer in the moment before a newer one reached it.
    offered: Vec<Arc<Track>>,
}

/// The current track, the queues around it and the engine that plays them.
///
/// Call [`Self::handle`] with every engine event, and [`Self::tick`] about once a second while a
/// sleep timer runs. After any call, [`Self::take_session_to_save`] and [`Self::take_heard_tracks`]
/// hand out work for a worker thread.
pub struct Player {
    parts: PlayerParts,
    queues: HashMap<QueueOrigin, Queue>,
    current: Option<Current>,
    lineup: Lineup,
    levels: VolumeLevels,
    sent_volume: Option<f32>,
    sleep_timer: SleepTimer,
    listen: ListenTracker,
    heard: Vec<Arc<Track>>,
    session: SessionKeeper,
}

impl fmt::Debug for Player {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Player")
            .field("status", &self.status())
            .finish_non_exhaustive()
    }
}

/// The queue that plays, with what is needed to work on it.
struct Playing<'a> {
    current_id: &'a str,
    queue: &'a mut Queue,
    pick: &'a mut PickIndex,
}

impl Player {
    pub fn new(parts: PlayerParts) -> Self {
        Self {
            parts,
            queues: HashMap::new(),
            current: None,
            lineup: Lineup::default(),
            levels: VolumeLevels {
                user: 1.0,
                gain_db: None,
                is_normalizing: true,
                fade: 1.0,
            },
            sent_volume: None,
            sleep_timer: SleepTimer::Off,
            listen: ListenTracker::default(),
            heard: Vec::new(),
            session: SessionKeeper::default(),
        }
    }

    // What the window shows.

    pub fn current_track(&self) -> Option<&Arc<Track>> {
        self.current.as_ref().map(|current| &current.track)
    }

    /// The page the current track was started from.
    pub fn origin(&self) -> Option<&QueueOrigin> {
        self.current.as_ref().map(|current| &current.origin)
    }

    /// `None` while no track is loaded.
    pub fn status(&self) -> Option<PlaybackStatus> {
        self.current.as_ref().map(|current| current.status)
    }

    pub fn is_playing(&self) -> bool {
        self.status() == Some(PlaybackStatus::Playing)
    }

    /// Whether the engine waits for data.
    pub fn is_buffering(&self) -> bool {
        self.current
            .as_ref()
            .is_some_and(|current| current.is_buffering && current.status.is_loaded())
    }

    /// Why the current track stopped; [`Self::play`] retries it from where it stopped.
    pub fn failure(&self) -> Option<PlaybackFailure> {
        match self.status() {
            Some(PlaybackStatus::Failed(failure)) => Some(failure),
            _ => None,
        }
    }

    pub fn progress(&self, now: Instant) -> Progress {
        self.current
            .as_ref()
            .map_or_else(Progress::default, |current| current.progress(now))
    }

    /// Everything in the playing queue, in playing order.
    pub fn queue(&self) -> &[Arc<Track>] {
        self.playing_queue().map_or(&[], Queue::order)
    }

    /// Up Next: the tracks after the current one. Empty on the last track, though a new
    /// shuffled round follows it when [`Self::has_next`].
    pub fn upcoming(&self) -> &[Arc<Track>] {
        match (&self.current, self.playing_queue()) {
            (Some(current), Some(queue)) => queue.upcoming(&current.track.id),
            _ => &[],
        }
    }

    /// The playing queue's mode.
    pub fn mode(&self) -> PlaybackMode {
        self.playing_queue().map(Queue::mode).unwrap_or_default()
    }

    pub fn has_next(&self) -> bool {
        self.current.as_ref().is_some_and(|current| {
            self.playing_queue()
                .is_some_and(|queue| queue.has_next(&current.track.id))
        })
    }

    pub fn has_previous(&self) -> bool {
        self.current.as_ref().is_some_and(|current| {
            self.playing_queue()
                .is_some_and(|queue| queue.previous(&current.track.id).is_some())
        })
    }

    fn playing_queue(&self) -> Option<&Queue> {
        self.queues.get(&self.current.as_ref()?.origin)
    }

    fn playing(&mut self) -> Option<Playing<'_>> {
        let current = self.current.as_ref()?;
        Some(Playing {
            current_id: &current.track.id,
            queue: self.queues.get_mut(&current.origin)?,
            pick: &mut self.parts.pick_index,
        })
    }

    // Queues.

    /// Takes the songs a page shows, whenever they change and before one of them is played.
    /// A song that plays keeps its queue when a search or a new sort no longer shows it.
    pub fn register_queue(&mut self, source: QueueSource, now: Instant) {
        let tracks = source.tracks.into_iter().map(Arc::new).collect();
        let playing_id = self
            .current
            .as_ref()
            .filter(|current| current.origin == source.origin)
            .map(|current| current.track.id.as_str());
        let pick = &mut self.parts.pick_index;
        if let Some(queue) = self.queues.get_mut(&source.origin) {
            queue.update(tracks, playing_id, pick);
            queue.set_mode(source.mode, playing_id, pick);
        } else {
            let queue = Queue::new(tracks, source.mode, pick);
            self.queues.insert(source.origin, queue);
        }
        self.restore_waiting_session(now);
        self.refresh_next();
    }

    /// Forgets a page's queue once the page closes, unless it plays.
    pub fn release_queue(&mut self, origin: &QueueOrigin) {
        if self.origin() != Some(origin) {
            self.queues.remove(origin);
        }
    }

    /// The listener switched to another music source: stops, and forgets every other queue.
    pub fn change_source(&mut self, origin: &QueueOrigin) {
        self.queues.retain(|registered, _| registered == origin);
        self.current = None;
        self.lineup = Lineup::default();
        self.parts.engine.stop();
    }

    /// Switches a page's queue to `mode`, which lines its songs up afresh.
    pub fn set_mode(&mut self, origin: &QueueOrigin, mode: PlaybackMode) {
        let playing_id = self
            .current
            .as_ref()
            .filter(|current| current.origin == *origin)
            .map(|current| current.track.id.as_str());
        if let Some(queue) = self.queues.get_mut(origin) {
            queue.set_mode(mode, playing_id, &mut self.parts.pick_index);
        }
        self.refresh_next();
    }

    /// Lines `track` up right after the current one, from any page. Nothing while none is loaded.
    pub fn play_next(&mut self, track: &Track) {
        if let Some(playing) = self.playing() {
            playing
                .queue
                .play_next(playing.current_id, Arc::new(track.clone()));
        }
        self.refresh_next();
    }

    /// Lines `track` up after everything else, from any page. Nothing while none is loaded.
    pub fn add_to_queue(&mut self, track: &Track) {
        if let Some(playing) = self.playing() {
            playing
                .queue
                .play_last(playing.current_id, Arc::new(track.clone()));
        }
        self.refresh_next();
    }

    pub fn remove_upcoming(&mut self, track_id: &str) {
        if let Some(playing) = self.playing() {
            playing.queue.remove_upcoming(playing.current_id, track_id);
        }
        self.refresh_next();
    }

    /// Moves an upcoming track to `index` in [`Self::upcoming`].
    pub fn move_upcoming(&mut self, track_id: &str, index: usize) {
        if let Some(playing) = self.playing() {
            playing
                .queue
                .move_upcoming(playing.current_id, track_id, index);
        }
        self.refresh_next();
    }

    /// A download finished or was removed: the next track may play from somewhere else now.
    pub fn refresh_next(&mut self) {
        let next = self.wanted_next();
        let is_same = match (&next, &self.lineup.next) {
            (Some((_, wanted)), Some((_, told))) => wanted == told,
            (None, None) => true,
            _ => false,
        };
        if !is_same {
            self.offer_next(next);
        }
    }

    fn wanted_next(&mut self) -> Option<(Arc<Track>, AudioItem)> {
        let current = self.current.as_ref()?;
        if !current.status.is_loaded() {
            return None;
        }
        let track = if self.mode() == PlaybackMode::Repeat {
            Arc::clone(&self.current.as_ref()?.track)
        } else {
            let playing = self.playing()?;
            playing.queue.next(playing.current_id, playing.pick)?
        };
        let item = self.audio_item(&track);
        Some((track, item))
    }

    fn offer_next(&mut self, next: Option<(Arc<Track>, AudioItem)>) {
        if let Some((track, _)) = &next
            && !self
                .lineup
                .offered
                .iter()
                .any(|offered| offered.id == track.id)
        {
            self.lineup.offered.push(Arc::clone(track));
        }
        let item = next.as_ref().map(|(_, item)| item.clone());
        self.lineup.next = next;
        self.parts.engine.set_next(item);
    }

    fn audio_item(&self, track: &Track) -> AudioItem {
        AudioItem {
            track_id: track.id.clone(),
            uri: (self.parts.resolve_address)(track),
        }
    }

    /// The next song, when it is worth downloading into the cache now. Call
    /// [`Self::refresh_next`] once it is there.
    pub fn track_to_prepare(&self, policy: PreparePolicy) -> Option<&Arc<Track>> {
        let (track, item) = self.lineup.next.as_ref()?;
        let is_worth_it = self.mode() != PlaybackMode::Repeat
            && prepare::is_worth_preparing(track, &item.uri, policy);
        is_worth_it.then_some(track)
    }

    // Volume.

    /// The listener's volume, from 0 to 1.
    pub const fn volume(&self) -> f32 {
        self.levels.user
    }

    pub fn set_volume(&mut self, volume: f32) {
        self.levels.user = volume.clamp(0.0, 1.0);
        self.refresh_volume();
    }

    /// Whether songs play equally loud, when their source knows how loud they are.
    pub fn set_normalizing(&mut self, is_normalizing: bool) {
        self.levels.is_normalizing = is_normalizing;
        self.refresh_volume();
    }

    fn refresh_volume(&mut self) {
        self.levels.gain_db = self.current_track().and_then(|track| track.gain_db);
        let volume = output_volume(self.levels);
        if self.sent_volume != Some(volume) {
            self.sent_volume = Some(volume);
            self.parts.engine.set_volume(volume);
        }
    }

    // Sleep timer.

    pub const fn sleep_timer(&self) -> SleepTimer {
        self.sleep_timer
    }

    pub fn start_sleep_timer(&mut self, choice: SleepChoice, now: Instant) {
        self.sleep_timer = SleepTimer::start(choice, now);
        self.tick(now);
    }

    pub fn turn_off_sleep_timer(&mut self, now: Instant) {
        self.sleep_timer = SleepTimer::Off;
        self.tick(now);
    }

    // Session.

    /// Brings a saved session back, paused, once its page has registered a queue that holds the
    /// track. Playing anything first drops it.
    pub fn restore_session(&mut self, session: PlaybackSession, now: Instant) {
        self.session.waiting = Some(session);
        self.restore_waiting_session(now);
    }

    fn restore_waiting_session(&mut self, now: Instant) {
        let found = self.session.waiting.take_if(|_| self.current.is_none());
        let Some(session) = found else {
            self.session.waiting = None;
            return;
        };
        let queue = self.queues.get_mut(&session.origin);
        let found = queue.and_then(|queue| Some((queue.find(&session.track_id)?, queue)));
        let Some((track, queue)) = found else {
            self.session.waiting = Some(session);
            return;
        };
        queue.start_from(&track.id, None, &mut self.parts.pick_index);
        let origin = session.origin.clone();
        let seconds = session.position_seconds;
        self.session.restored(session);
        self.current = Some(Current::new(track, origin));
        self.load(seconds, PlaybackStart::Paused, now);
    }

    /// The song a saved session waits for, when it is one of `origin`.
    pub fn awaited_track(&self, origin: &QueueOrigin) -> Option<&str> {
        let waiting = self.session.waiting.as_ref();
        let waiting = waiting.filter(|session| session.origin == *origin);
        waiting.map(|session| session.track_id.as_str())
    }

    /// Where playback is, to save when the app quits.
    pub fn session(&self, now: Instant) -> Option<PlaybackSession> {
        let current = self.current.as_ref()?;
        Some(PlaybackSession {
            origin: current.origin.clone(),
            track_id: current.track.id.clone(),
            position_seconds: current.progress(now).position_seconds,
        })
    }

    /// The session to write to disk, when it changed enough to matter.
    pub const fn take_session_to_save(&mut self) -> Option<PlaybackSession> {
        self.session.take_due()
    }

    /// Tracks heard long enough to count as a play since the last call. Tell their servers.
    pub fn take_heard_tracks(&mut self) -> Vec<Arc<Track>> {
        std::mem::take(&mut self.heard)
    }
}

#[cfg(test)]
mod tests;
