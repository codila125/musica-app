//! The words of the songs that were looked at, and which line is being sung.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;

use rune::{ScrollPos, ScrollSource, Spring, Tx, WakeKey};

use crate::downloads::storage_key;
use crate::lyrics::lrc::{LyricLine, active_line, parse};
use crate::state::State;

/// The key of the lyrics' viewport.
pub const LYRICS_KEY: &str = "lyrics";
/// How far down the viewport the sung line rests.
const RESTING_PLACE: f32 = 0.38;
/// After scrolling by hand the lyrics stay put this long before following again.
const HANDS_OFF: f64 = 4.0;
const HANDS_OFF_WAKE: WakeKey = WakeKey::new(0x4e50_0020);
const LAYOUT_WAKE: WakeKey = WakeKey::new(0x4e50_0021);
const LAYOUT_WAIT: f64 = 0.03;
const GLIDE: Spring = Spring::new(0.62, 0.0);

#[derive(Clone, Debug, PartialEq)]
pub enum Lyrics {
    Loading,
    Missing,
    Plain(String),
    Synced(Vec<LyricLine>),
}

impl Lyrics {
    fn of(found: Option<String>) -> Self {
        match found {
            None => Self::Missing,
            Some(text) => parse(&text).map_or(Self::Plain(text), Self::Synced),
        }
    }
}

/// The lyrics found since the app started, by song.
#[derive(Debug, Default)]
pub struct LyricsShelf(HashMap<String, Arc<Lyrics>>);

/// Keeps the sung line in sight.
#[derive(Debug, Default)]
pub struct LyricFollow {
    active: Option<usize>,
    offset: f32,
    /// Set while the listener reads elsewhere in the song.
    paused_until: Option<f64>,
    /// The first jump, once the lyrics are laid out, is not a journey.
    has_arrived: bool,
}

impl LyricFollow {
    pub fn start_over(&mut self) {
        *self = Self::default();
    }

    pub const fn active(&self) -> Option<usize> {
        self.active
    }
}

pub fn line_key(index: usize) -> String {
    format!("lyric line {index}")
}

impl State {
    /// The lyrics of the song that plays, for the open panel.
    pub(super) fn lyrics(&self) -> Option<&Arc<Lyrics>> {
        let track = self.playback.player().current_track()?;
        self.now_playing.lyrics.0.get(&storage_key(track))
    }

    /// Finds the lyrics unless they are known. Missing ones are looked for again each time.
    pub(super) fn open_lyrics(&mut self, tx: &mut Tx) {
        self.now_playing.follow.start_over();
        tx.wake_at_key(LAYOUT_WAKE, tx.clock());
        let Some(track) = self.playback.player().current_track().cloned() else {
            return;
        };
        let known = self.lyrics().map(Arc::as_ref);
        if !matches!(known, None | Some(Lyrics::Missing)) {
            return;
        }
        let key = storage_key(&track);
        let loading = Arc::new(Lyrics::Loading);
        self.now_playing.lyrics.0.insert(key.clone(), loading);
        let finder = Arc::clone(&self.services.lyrics);
        let source = self.source_of(&track);
        let online = self.online_lyrics();
        self.executor.run(
            move || Lyrics::of(finder.find(&track, source.as_deref(), online)),
            move |state, lyrics, tx| {
                state.now_playing.lyrics.0.insert(key, Arc::new(lyrics));
                tx.wake_at_key(LAYOUT_WAKE, tx.clock());
            },
        );
    }

    /// Lyrics without looking for them, for pictures.
    #[cfg(debug_assertions)]
    pub(super) fn put_lyrics(&mut self, words: Option<&str>) {
        let Some(track) = self.playback.player().current_track() else {
            return;
        };
        let lyrics = Arc::new(Lyrics::of(words.map(str::to_owned)));
        self.now_playing.lyrics.0.insert(storage_key(track), lyrics);
    }

    /// Notices when the next line is sung. Answers whether the window has to show it.
    pub(super) fn follow_lyrics(&mut self, now: f64, tx: &mut Tx) -> bool {
        if !self.shows_lyrics() {
            return false;
        }
        let Some(Lyrics::Synced(lines)) = self.lyrics().map(Arc::as_ref) else {
            return false;
        };
        let progress = self.playback.player().progress(Instant::now());
        let active = active_line(lines, progress.position_seconds);
        let follow = &mut self.now_playing.follow;
        let has_moved = std::mem::replace(&mut follow.active, active) != active;
        let is_back = follow.paused_until.take_if(|until| *until <= now).is_some();
        if let Some(until) = follow.paused_until {
            tx.wake_at_key(HANDS_OFF_WAKE, until);
        } else if has_moved || is_back || !follow.has_arrived {
            self.bring_line_into_place(now, tx);
        }
        has_moved
    }

    fn bring_line_into_place(&mut self, now: f64, tx: &mut Tx) {
        let Some(active) = self.now_playing.follow.active else {
            self.now_playing.follow.has_arrived = true;
            return;
        };
        // Until the lyrics are on screen there is nothing to measure, so it asks again.
        if !self.now_playing.follow.has_arrived {
            tx.wake_at_key(LAYOUT_WAKE, now + LAYOUT_WAIT);
        }
        tx.read_layout::<Self>(LYRICS_KEY, move |_, viewport, tx| {
            tx.live_only();
            let Some(viewport) = viewport else {
                return;
            };
            Self::read_sung_line(active, viewport, tx);
        });
    }

    fn read_sung_line(line: usize, viewport: [f32; 4], tx: &mut Tx) {
        tx.read_layout::<Self>(line_key(line), move |state, line, tx| {
            tx.live_only();
            if let Some(line) = line {
                state.scroll_to_line(line, viewport, tx);
            }
        });
    }

    fn scroll_to_line(&mut self, line: [f32; 4], viewport: [f32; 4], tx: &mut Tx) {
        let follow = &mut self.now_playing.follow;
        let offset = resting_offset(follow.offset, line, viewport);
        if std::mem::replace(&mut follow.has_arrived, true) {
            tx.scroll_to_with(LYRICS_KEY, 0.0, offset, GLIDE);
        } else {
            tx.scroll_to_instant(LYRICS_KEY, 0.0, offset);
        }
    }

    pub(super) fn hear_lyrics_scroll(&mut self, position: ScrollPos, tx: &mut Tx) {
        tx.live_only();
        let follow = &mut self.now_playing.follow;
        follow.offset = position.offset[1];
        if matches!(
            position.source,
            ScrollSource::Direct | ScrollSource::Momentum
        ) {
            let until = tx.clock() + HANDS_OFF;
            follow.paused_until = Some(until);
            tx.wake_at_key(HANDS_OFF_WAKE, until);
        }
    }

    /// Plays on from a line, which the lyrics then follow at once.
    pub(super) fn sing_from(&mut self, seconds: f64) {
        self.now_playing.follow.paused_until = None;
        self.seek_to(seconds);
    }
}

/// Where to scroll so that the middle of a line rests at its place. Both are where they are now,
/// with the viewport scrolled by `offset`.
fn resting_offset(offset: f32, line: [f32; 4], viewport: [f32; 4]) -> f32 {
    let [_, line_top, _, line_height] = line;
    let [_, top, _, height] = viewport;
    let middle = line_top + line_height / 2.0 - top;
    height.mul_add(-RESTING_PLACE, offset + middle).max(0.0)
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use super::*;
    use crate::now_playing::Panel;
    use crate::now_playing::tests::playing_track;
    use crate::player::test_support::track;

    #[test]
    fn tells_timed_lyrics_from_plain_ones() {
        // Given what may be found for a song
        let found = [None, Some("Just words"), Some("[00:01.00] First")];

        // When it is taken in
        let lyrics = found.map(|found| Lyrics::of(found.map(str::to_owned)));

        // Then only the timed ones can be followed
        assert_eq!(lyrics[0], Lyrics::Missing);
        assert_eq!(lyrics[1], Lyrics::Plain("Just words".to_owned()));
        assert!(matches!(&lyrics[2], Lyrics::Synced(lines) if lines.len() == 1));
    }

    #[test]
    fn keeps_the_lyrics_it_found() {
        // Given a song that brings its own words
        let mut bench = playing_track(crate::music::Track {
            lyrics: Some("La la".to_owned()),
            ..track("a")
        });
        let mut tx = Tx::default();
        bench.state.open_player(Some(Panel::Lyrics), &mut tx);
        let at_first = bench.state.lyrics().cloned();
        bench.settle();

        // When the lyrics are opened again
        bench.state.open_player(None, &mut tx);
        bench.state.open_player(Some(Panel::Lyrics), &mut tx);

        // Then they are there without looking for them
        assert_eq!(at_first.as_deref(), Some(&Lyrics::Loading));
        let now = bench.state.lyrics().unwrap();
        assert_eq!(**now, Lyrics::Plain("La la".to_owned()));
    }

    #[test]
    fn looks_for_missing_lyrics_again() {
        // Given a song nobody had words for
        let mut bench = playing_track(track("a"));
        let mut tx = Tx::default();
        bench.state.open_player(Some(Panel::Lyrics), &mut tx);
        bench.settle();
        let at_first = bench.state.lyrics().cloned();

        // When the lyrics are opened once more
        bench.state.open_player(None, &mut tx);
        bench.state.open_player(Some(Panel::Lyrics), &mut tx);

        // Then they are looked for again
        assert_eq!(at_first.as_deref(), Some(&Lyrics::Missing));
        assert_eq!(**bench.state.lyrics().unwrap(), Lyrics::Loading);
    }

    #[test]
    fn rests_the_sung_line_above_the_middle() {
        // Given a viewport 400 high at 100, scrolled by 50, and a line 40 high at 300
        let (line, viewport) = ([0.0, 300.0, 200.0, 40.0], [0.0, 100.0, 200.0, 400.0]);

        // When the place to scroll to is worked out
        let offset = resting_offset(50.0, line, viewport);

        // Then the middle of the line comes to rest 152 below the top
        assert!((offset - (50.0 + 220.0 - 152.0)).abs() < 0.001);
    }
}
