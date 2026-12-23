//! What to remember about playback, so a relaunch can pick it up again.

use serde::{Deserialize, Serialize};

use super::QueueOrigin;

/// How far playback moves before its position is worth saving again.
const SAVE_INTERVAL_SECONDS: f64 = 10.0;

/// What is needed to resume after a relaunch. Holds ids only, never addresses.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PlaybackSession {
    pub origin: QueueOrigin,
    pub track_id: String,
    pub position_seconds: f64,
}

/// Knows what was saved last, and so what is worth saving next.
#[derive(Debug, Default)]
pub struct SessionKeeper {
    /// Waits for its page to register a queue that holds the track.
    pub waiting: Option<PlaybackSession>,
    saved: Option<PlaybackSession>,
    was_playing: bool,
    due: Option<PlaybackSession>,
}

impl SessionKeeper {
    /// `session` is back in the player, so it need not be saved again as it is.
    pub fn restored(&mut self, session: PlaybackSession) {
        self.saved = Some(session);
    }

    /// Compares where playback is with what was saved, and queues a save when it matters.
    pub fn observe(&mut self, mut session: PlaybackSession, is_playing: bool) {
        let has_paused = self.was_playing && !is_playing;
        self.was_playing = is_playing;
        let saved = self
            .saved
            .as_ref()
            .filter(|saved| saved.track_id == session.track_id && saved.origin == session.origin);
        let is_due = if let Some(saved) = saved {
            let moved = (session.position_seconds - saved.position_seconds).abs();
            has_paused || (is_playing && moved >= SAVE_INTERVAL_SECONDS)
        } else {
            session.position_seconds = 0.0;
            true
        };
        if is_due {
            self.saved = Some(session.clone());
            self.due = Some(session);
        }
    }

    /// The newest session not saved yet, once.
    pub const fn take_due(&mut self) -> Option<PlaybackSession> {
        self.due.take()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::SourceKind;

    fn session(track_id: &str, position_seconds: f64) -> PlaybackSession {
        PlaybackSession {
            origin: QueueOrigin::Songs(SourceKind::Jellyfin),
            track_id: track_id.to_owned(),
            position_seconds,
        }
    }

    /// A keeper that has just saved track "a" at `position_seconds`, playing.
    fn saved_at(position_seconds: f64) -> SessionKeeper {
        let mut keeper = SessionKeeper::default();
        keeper.restored(session("a", position_seconds));
        keeper.observe(session("a", position_seconds), true);
        keeper
    }

    #[test]
    fn reads_a_stored_session_back() {
        // Given a session of a playlist stored as JSON
        let stored = PlaybackSession {
            origin: QueueOrigin::Playlist {
                source: SourceKind::Subsonic,
                id: "7".to_owned(),
            },
            ..session("b", 42.0)
        };
        let json = serde_json::to_string(&stored).unwrap();

        // When it is read
        let read: PlaybackSession = serde_json::from_str(&json).unwrap();

        // Then the same session comes back
        assert_eq!(read, stored);
    }

    #[test]
    fn rejects_a_session_with_a_field_of_the_wrong_type() {
        // Given a stored session without a numeric position
        let json = r#"{"origin":"downloads","track_id":"b","position_seconds":"soon"}"#;

        // When it is read
        let read = serde_json::from_str::<PlaybackSession>(json);

        // Then there is nothing to restore
        assert!(read.unwrap_err().is_data());
    }

    #[test]
    fn saves_a_new_track_from_its_beginning() {
        // Given track "a" saved while it plays
        let mut keeper = saved_at(30.0);

        // When another track starts while the old position is still around
        keeper.observe(session("b", 30.0), true);

        // Then the new track is saved at its start, once
        assert_eq!(keeper.take_due(), Some(session("b", 0.0)));
        assert_eq!(keeper.take_due(), None);
    }

    #[test]
    fn saves_every_ten_seconds() {
        // Given a position saved at 30 seconds
        let mut keeper = saved_at(30.0);

        // When playback reaches 35, then 40 seconds
        keeper.observe(session("a", 35.0), true);
        let early = keeper.take_due();
        keeper.observe(session("a", 40.0), true);

        // Then only the second is saved
        assert_eq!(early, None);
        assert_eq!(keeper.take_due(), Some(session("a", 40.0)));
    }

    #[test]
    fn saves_after_a_seek_backwards() {
        // Given a position saved at 120 seconds
        let mut keeper = saved_at(120.0);

        // When the listener seeks back to 5 seconds
        keeper.observe(session("a", 5.0), true);

        // Then the new position is saved
        assert_eq!(keeper.take_due(), Some(session("a", 5.0)));
    }

    #[test]
    fn saves_when_playback_pauses() {
        // Given a track playing from its start
        let mut keeper = saved_at(0.0);

        // When it pauses at three seconds
        keeper.observe(session("a", 3.0), false);

        // Then the paused position is saved
        assert_eq!(keeper.take_due(), Some(session("a", 3.0)));
    }
}
