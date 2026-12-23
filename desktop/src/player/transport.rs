//! Playing, pausing, moving through the song and the queue, and following the engine.

use std::sync::Arc;
use std::time::Instant;

use super::playhead::{Playhead, Progress};
use super::{Lineup, PlaybackMode, Player, QueueOrigin};
use crate::music::Track;
use crate::platform::audio::{AudioEvent, PlaybackFailure, PlaybackStart};
use crate::play_reports::PlaybackSample;
use crate::sleep_timer::{SleepAction, SleepCheck, SleepTimer};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlaybackStatus {
    /// Playing, or about to once enough has arrived.
    Playing,
    Paused,
    /// The last track played to its end and nothing follows it.
    Ended,
    Failed(PlaybackFailure),
}

impl PlaybackStatus {
    /// Whether the engine still holds the track, so it can go on by itself.
    pub(super) const fn is_loaded(self) -> bool {
        matches!(self, Self::Playing | Self::Paused)
    }
}

/// The track the listener hears, or would hear after pressing play.
#[derive(Debug)]
pub(super) struct Current {
    pub track: Arc<Track>,
    pub origin: QueueOrigin,
    pub status: PlaybackStatus,
    pub is_buffering: bool,
    playhead: Playhead,
}

impl Current {
    pub fn new(track: Arc<Track>, origin: QueueOrigin) -> Self {
        Self {
            track,
            origin,
            status: PlaybackStatus::Paused,
            is_buffering: false,
            playhead: Playhead::default(),
        }
    }

    pub fn progress(&self, now: Instant) -> Progress {
        Progress {
            position_seconds: self.playhead.at(now),
            duration_seconds: self
                .playhead
                .duration()
                .unwrap_or_else(|| self.track.duration_ms as f64 / 1000.0),
        }
    }

    /// Playback stands still, for a reason in `status`.
    fn stop(&mut self, status: PlaybackStatus, now: Instant) {
        self.playhead.hold(now);
        self.status = status;
    }
}

impl Player {
    /// What clicking a song does: pauses or resumes the current one, or plays another.
    /// Register the page's queue first.
    pub fn toggle_track(&mut self, track: &Track, origin: &QueueOrigin, now: Instant) {
        let is_current = self.origin() == Some(origin)
            && self
                .current_track()
                .is_some_and(|current| current.id == track.id);
        if is_current {
            self.toggle(now);
            return;
        }
        if let Some(queue) = self.queues.get_mut(origin) {
            let playing = self
                .current
                .as_ref()
                .filter(|current| current.origin == *origin);
            let playing_id = playing.map(|current| current.track.id.as_str());
            queue.start_from(&track.id, playing_id, &mut self.parts.pick_index);
        }
        self.current = Some(Current::new(Arc::new(track.clone()), origin.clone()));
        self.load(0.0, PlaybackStart::Playing, now);
    }

    /// Goes to a song of the queue, which stays in the order it has.
    pub fn jump_to(&mut self, track_id: &str, now: Instant) {
        let queued = self.queue().iter().find(|track| track.id == track_id);
        if let Some(track) = queued.map(Arc::clone) {
            self.move_to(track);
            self.load(0.0, PlaybackStart::Playing, now);
        }
    }

    pub fn toggle(&mut self, now: Instant) {
        if self.is_playing() {
            self.pause(now);
        } else {
            self.play(now);
        }
    }

    /// Resumes, starts an ended track over, or retries a failed one from where it stopped.
    pub fn play(&mut self, now: Instant) {
        let Some(current) = &mut self.current else {
            return;
        };
        match current.status {
            PlaybackStatus::Playing => {}
            PlaybackStatus::Paused => {
                current.status = PlaybackStatus::Playing;
                self.parts.engine.play();
                self.tick(now);
            }
            PlaybackStatus::Ended => self.load(0.0, PlaybackStart::Playing, now),
            PlaybackStatus::Failed(_) => {
                let seconds = current.playhead.at(now);
                self.load(seconds, PlaybackStart::Playing, now);
            }
        }
    }

    pub fn pause(&mut self, now: Instant) {
        if let Some(current) = &mut self.current
            && current.status == PlaybackStatus::Playing
        {
            current.stop(PlaybackStatus::Paused, now);
            self.parts.engine.pause();
            self.tick(now);
        }
    }

    pub fn next(&mut self, now: Instant) {
        self.step_forward(PlaybackStart::Playing, now);
    }

    /// Plays the track before the current one, however far the current one is.
    pub fn previous(&mut self, now: Instant) {
        let previous = self
            .playing()
            .and_then(|playing| playing.queue.previous(playing.current_id).map(Arc::clone));
        if let Some(track) = previous {
            self.move_to(track);
            self.load(0.0, PlaybackStart::Playing, now);
        }
    }

    pub fn seek(&mut self, seconds: f64, now: Instant) {
        let Some(current) = &mut self.current else {
            return;
        };
        let duration = current.progress(now).duration_seconds;
        let end = if duration > 0.0 { duration } else { f64::MAX };
        let seconds = seconds.clamp(0.0, end);
        if current.status == PlaybackStatus::Ended {
            self.load(seconds, PlaybackStart::Paused, now);
            return;
        }
        current.playhead.jump(seconds, now);
        if current.status.is_loaded() {
            self.parts.engine.seek(seconds);
        }
    }

    /// Follows what the engine reports. Reports about a track that is gone are ignored.
    pub fn handle(&mut self, event: AudioEvent, now: Instant) {
        match event {
            AudioEvent::Advanced { track_id } => self.follow_advance(&track_id, now),
            AudioEvent::Finished { track_id } => self.follow_end(&track_id, now),
            AudioEvent::Failed { track_id, failure } => {
                if let Some(current) = self.loaded(&track_id) {
                    current.stop(PlaybackStatus::Failed(failure), now);
                    self.lineup = Lineup::default();
                }
            }
            AudioEvent::Buffering(is_buffering) => self.follow_buffering(is_buffering, now),
            AudioEvent::Position { seconds, duration } => {
                let report = Progress {
                    position_seconds: seconds,
                    duration_seconds: duration.unwrap_or_default(),
                };
                self.follow_position(report, now);
            }
        }
        self.tick(now);
    }

    /// Lets time pass: ends or fades a sleep timer, and notices when the session needs saving.
    pub fn tick(&mut self, now: Instant) {
        let progress = self.progress(now);
        let action = self.sleep_timer.action(SleepCheck {
            now,
            is_playing: self.is_playing(),
            position_seconds: progress.position_seconds,
            duration_seconds: progress.duration_seconds,
        });
        if action != SleepAction::Continue {
            self.sleep_timer = SleepTimer::Off;
        }
        self.levels.fade = self.sleep_timer.fade(now);
        if action == SleepAction::Pause {
            self.pause(now);
        }
        self.refresh_volume();
        if let Some(session) = self.session(now) {
            let is_playing = self.is_playing();
            self.session.observe(session, is_playing);
        }
    }

    /// Gives the engine the current track, and what follows it.
    pub(super) fn load(&mut self, seconds: f64, starts: PlaybackStart, now: Instant) {
        let Some(current) = &mut self.current else {
            return;
        };
        current.status = match starts {
            PlaybackStart::Playing => PlaybackStatus::Playing,
            PlaybackStart::Paused => PlaybackStatus::Paused,
        };
        current.is_buffering = false;
        current.playhead.jump(seconds, now);
        let track = Arc::clone(&current.track);
        self.session.waiting = None;
        self.refresh_volume();
        let item = self.audio_item(&track);
        self.parts.engine.load(item, seconds, starts);
        self.lineup = Lineup::default();
        let next = self.wanted_next();
        self.offer_next(next);
        self.tick(now);
    }

    fn step_forward(&mut self, starts: PlaybackStart, now: Instant) {
        let next = self
            .playing()
            .and_then(|playing| playing.queue.advance(playing.current_id, playing.pick));
        if let Some(track) = next {
            self.move_to(track);
            self.load(0.0, starts, now);
        }
    }

    /// Makes `track` current within the queue that plays.
    fn move_to(&mut self, track: Arc<Track>) {
        self.current = self
            .current
            .take()
            .map(|current| Current::new(track, current.origin));
    }

    /// The current track, when the engine still plays `track_id`.
    fn loaded(&mut self, track_id: &str) -> Option<&mut Current> {
        self.current
            .as_mut()
            .filter(|current| current.track.id == track_id && current.status.is_loaded())
    }

    /// The engine went on to a track it was offered.
    fn follow_advance(&mut self, track_id: &str, now: Instant) {
        let offered = self
            .lineup
            .offered
            .iter()
            .find(|offered| offered.id == track_id);
        let (Some(track), Some(status)) = (offered.map(Arc::clone), self.status()) else {
            log::debug!("ignored an advance from before the last load");
            return;
        };
        if self
            .current_track()
            .is_some_and(|current| current.id != track_id)
        {
            if let Some(playing) = self.playing() {
                playing.queue.advance(playing.current_id, playing.pick);
            }
            let is_removed = self.queue().iter().all(|queued| queued.id != track_id);
            if is_removed && self.has_next() {
                self.step_forward(PlaybackStart::Playing, now);
                return;
            }
        }
        self.move_to(track);
        if let Some(current) = &mut self.current {
            current.status = status;
        }
        let next = self.wanted_next();
        self.offer_next(next);
        if self.end_sleep_with_track() {
            self.pause(now);
        }
    }

    /// The engine ran out: nothing was offered in time, or nothing follows.
    fn follow_end(&mut self, track_id: &str, now: Instant) {
        let Some(current) = self.loaded(track_id) else {
            return;
        };
        let was_paused = current.status == PlaybackStatus::Paused;
        let starts = if self.end_sleep_with_track() || was_paused {
            PlaybackStart::Paused
        } else {
            PlaybackStart::Playing
        };
        if self.mode() == PlaybackMode::Repeat {
            self.load(0.0, starts, now);
        } else if self.has_next() {
            self.step_forward(starts, now);
        } else if let Some(current) = &mut self.current {
            let end = current.progress(now).duration_seconds;
            current.playhead.jump(end, now);
            current.stop(PlaybackStatus::Ended, now);
            self.lineup = Lineup::default();
        }
    }

    /// Whether the track that just ended was the last one before sleep.
    fn end_sleep_with_track(&mut self) -> bool {
        let is_over = self.sleep_timer == SleepTimer::EndOfTrack;
        if is_over {
            self.sleep_timer = SleepTimer::Off;
        }
        is_over
    }

    fn follow_buffering(&mut self, is_buffering: bool, now: Instant) {
        if let Some(current) = &mut self.current {
            current.is_buffering = is_buffering;
            current.playhead.hold(now);
        }
    }

    fn follow_position(&mut self, report: Progress, now: Instant) {
        let Some(current) = self
            .current
            .as_mut()
            .filter(|current| current.status.is_loaded())
        else {
            return;
        };
        if !current.playhead.report(report, now) {
            return;
        }
        if current.status != PlaybackStatus::Playing || current.is_buffering {
            current.playhead.hold(now);
        }
        let is_newly_heard = self.listen.record(PlaybackSample {
            track_id: &current.track.id,
            position_seconds: report.position_seconds,
            duration_seconds: current.progress(now).duration_seconds,
        });
        if is_newly_heard {
            self.heard.push(Arc::clone(&current.track));
        }
    }
}
