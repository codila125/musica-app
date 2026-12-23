//! One page's queue: the songs it holds, the order they play in, and what follows the last one.

use std::collections::HashSet;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use super::shuffle::{PickIndex, shuffle};
use crate::music::Track;

pub type Tracks = Vec<Arc<Track>>;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaybackMode {
    #[default]
    Normal,
    Shuffle,
    /// The current track, over and over.
    Repeat,
}

impl PlaybackMode {
    /// What the mode button switches to.
    pub const fn cycled(self) -> Self {
        match self {
            Self::Normal => Self::Shuffle,
            Self::Shuffle => Self::Repeat,
            Self::Repeat => Self::Normal,
        }
    }
}

#[derive(Debug)]
pub struct Queue {
    tracks: Tracks,
    mode: PlaybackMode,
    order: Tracks,
    /// The shuffled round that follows the last track, drawn once so what is announced plays.
    round: Option<Tracks>,
    /// The page's newer list, when it no longer holds the song that plays from the old one.
    waiting: Option<Tracks>,
}

impl Queue {
    pub fn new(tracks: Tracks, mode: PlaybackMode, pick: &mut PickIndex) -> Self {
        let tracks = unique(tracks);
        let order = ordered(&tracks, mode, pick);
        Self {
            tracks,
            mode,
            order,
            round: None,
            waiting: None,
        }
    }

    pub const fn mode(&self) -> PlaybackMode {
        self.mode
    }

    pub fn order(&self) -> &[Arc<Track>] {
        &self.order
    }

    pub fn find(&self, id: &str) -> Option<Arc<Track>> {
        find(&self.tracks, id)
    }

    /// Takes the page's current list. `playing_id` is the track that plays from this queue.
    pub fn update(&mut self, tracks: Tracks, playing_id: Option<&str>, pick: &mut PickIndex) {
        let tracks = unique(tracks);
        self.waiting = None;
        if tracks == self.tracks {
            return;
        }
        let is_playing_gone =
            playing_id.is_some_and(|id| self.position(id).is_some() && !has(&tracks, id));
        if is_playing_gone {
            self.waiting = Some(tracks);
            return;
        }
        if !self.tracks.is_empty() && tracks.starts_with(&self.tracks) {
            self.append_page(tracks, pick);
            return;
        }
        let mut fresh = Self::new(tracks, self.mode, pick);
        if let Some(playing) = playing_id.and_then(|id| find(&self.order, id)) {
            fresh.lead_with(&playing);
            self.keep_guests(&mut fresh.order, &playing.id);
        }
        *self = fresh;
    }

    /// Another page of the same list was loaded: what is lined up already stays as it is.
    fn append_page(&mut self, tracks: Tracks, pick: &mut PickIndex) {
        let mut added: Tracks = tracks
            .iter()
            .skip(self.tracks.len())
            .filter(|track| self.position(&track.id).is_none())
            .map(Arc::clone)
            .collect();
        if self.mode == PlaybackMode::Shuffle {
            shuffle(&mut added, pick);
        }
        self.order.extend(added);
        self.tracks = tracks;
        self.round = None;
    }

    /// The listener picked `id` from the page, so the page's newest list plays from here on. In a
    /// shuffled order it comes right after `playing_id`, so no other song is skipped.
    pub fn start_from(&mut self, id: &str, playing_id: Option<&str>, pick: &mut PickIndex) {
        if let Some(tracks) = self.waiting.take() {
            *self = Self::new(tracks, self.mode, pick);
        }
        let Some(track) = self.find(id) else {
            return;
        };
        match playing_id.filter(|playing| self.position(playing).is_some()) {
            Some(playing) if self.mode == PlaybackMode::Shuffle => self.play_next(playing, track),
            _ => self.lead_with(&track),
        }
    }

    /// Starts a shuffled order with `track`, so every other song plays before one comes again.
    fn lead_with(&mut self, track: &Arc<Track>) {
        if self.mode == PlaybackMode::Shuffle {
            let mut order = without(&self.order, &track.id);
            order.insert(0, Arc::clone(track));
            self.set_order(order);
        }
    }

    /// Lines the page's songs up afresh. Songs from other pages stay where the listener put them.
    pub fn set_mode(&mut self, mode: PlaybackMode, playing_id: Option<&str>, pick: &mut PickIndex) {
        if mode == self.mode {
            return;
        }
        let waiting = self.waiting.take();
        let mut fresh = Self::new(self.tracks.clone(), mode, pick);
        if let Some(playing) = playing_id.and_then(|id| find(&self.order, id)) {
            fresh.lead_with(&playing);
            self.keep_guests(&mut fresh.order, &playing.id);
        }
        *self = Self { waiting, ..fresh };
    }

    /// Puts the songs that are not the page's own into `order`: the playing one behind the song
    /// it followed, and those still to come right behind the playing one.
    fn keep_guests(&self, order: &mut Tracks, playing_id: &str) {
        let place = |order: &Tracks, id: &str| order.iter().position(|track| track.id == id);
        let known: HashSet<String> = order.iter().map(|track| track.id.clone()).collect();
        let is_guest =
            |track: &&Arc<Track>| !has(&self.tracks, &track.id) && !known.contains(&track.id);
        let Some(playing) = self.position(playing_id) else {
            return;
        };
        let Some(current) = self.order.get(playing) else {
            return;
        };
        if is_guest(&current) {
            let mut before = self.order.iter().take(playing).rev();
            let after = before.find_map(|track| place(order, &track.id));
            order.insert(after.map_or(0, |index| index + 1), Arc::clone(current));
        }
        let first = place(order, &current.id).map_or(0, |index| index + 1);
        let guests = self.order.iter().skip(playing + 1).filter(is_guest);
        order.splice(first..first, guests.map(Arc::clone));
    }

    fn set_order(&mut self, order: Tracks) {
        self.order = order;
        self.round = None;
    }

    fn position(&self, id: &str) -> Option<usize> {
        self.order.iter().position(|track| track.id == id)
    }

    fn is_last(&self, id: &str) -> bool {
        self.order.last().is_some_and(|track| track.id == id)
    }

    pub fn upcoming(&self, current_id: &str) -> &[Arc<Track>] {
        self.position(current_id)
            .and_then(|index| self.order.get(index + 1..))
            .unwrap_or_default()
    }

    pub fn previous(&self, current_id: &str) -> Option<&Arc<Track>> {
        self.order.get(self.position(current_id)?.checked_sub(1)?)
    }

    /// Whether Next can play: an upcoming track, or a new round once the last track plays.
    pub fn has_next(&self, current_id: &str) -> bool {
        !self.upcoming(current_id).is_empty()
            || (self.is_last(current_id) && self.tracks.iter().any(|track| track.id != current_id))
    }

    /// The track after `current_id`. On the last track a fresh shuffled round of the others is
    /// drawn, so listening never runs dry.
    pub fn next(&mut self, current_id: &str, pick: &mut PickIndex) -> Option<Arc<Track>> {
        if !self.is_last(current_id) {
            return self.upcoming(current_id).first().map(Arc::clone);
        }
        if self.round.is_none() {
            self.round = Some(self.draw_round(current_id, pick));
        }
        self.round.as_ref()?.first().map(Arc::clone)
    }

    /// Every song but the current one. Those of the later half were heard just now, so they wait
    /// until the others have played.
    fn draw_round(&self, current_id: &str, pick: &mut PickIndex) -> Tracks {
        let later = self.order.iter().skip(self.order.len() / 2);
        let just_heard: HashSet<&str> = later.map(|track| track.id.as_str()).collect();
        let others = without(&self.tracks, current_id).into_iter();
        let (mut last, mut round): (Tracks, Tracks) =
            others.partition(|track| just_heard.contains(track.id.as_str()));
        shuffle(&mut round, pick);
        shuffle(&mut last, pick);
        round.append(&mut last);
        round
    }

    /// Playback steps forward off `current_id`: off the last track, the new round takes over.
    pub fn advance(&mut self, current_id: &str, pick: &mut PickIndex) -> Option<Arc<Track>> {
        let next = self.next(current_id, pick)?;
        if self.is_last(current_id) {
            let round = self.round.take().unwrap_or_default();
            self.order = self.order.pop().into_iter().chain(round).collect();
        }
        Some(next)
    }

    pub fn play_next(&mut self, current_id: &str, track: Arc<Track>) {
        self.place(current_id, track, |_| 0);
    }

    pub fn play_last(&mut self, current_id: &str, track: Arc<Track>) {
        self.place(current_id, track, |upcoming| upcoming);
    }

    /// Moves `track` to where `choose` puts it, given how many tracks are upcoming without it.
    fn place(&mut self, current_id: &str, track: Arc<Track>, choose: fn(usize) -> usize) {
        if track.id == current_id || self.position(current_id).is_none() {
            return;
        }
        let mut order = without(&self.order, &track.id);
        let first = order
            .iter()
            .take_while(|other| other.id != current_id)
            .count()
            + 1;
        let index = first + choose(order.len().saturating_sub(first));
        order.insert(index.min(order.len()), track);
        self.set_order(order);
    }

    pub fn remove_upcoming(&mut self, current_id: &str, id: &str) {
        if has(self.upcoming(current_id), id) {
            self.set_order(without(&self.order, id));
        }
    }

    /// Moves an upcoming track to `index` among the upcoming ones.
    pub fn move_upcoming(&mut self, current_id: &str, id: &str, index: usize) {
        let upcoming = self.upcoming(current_id);
        let Some(track) = find(upcoming, id).filter(|_| index < upcoming.len()) else {
            return;
        };
        let first = self.order.len() - upcoming.len();
        let mut order = without(&self.order, id);
        order.insert(first + index, track);
        self.set_order(order);
    }
}

fn ordered(tracks: &Tracks, mode: PlaybackMode, pick: &mut PickIndex) -> Tracks {
    let mut order = tracks.clone();
    if mode == PlaybackMode::Shuffle {
        shuffle(&mut order, pick);
    }
    order
}

/// A playlist may hold a song twice; playing it by id would then go in circles.
fn unique(mut tracks: Tracks) -> Tracks {
    let mut seen = HashSet::new();
    tracks.retain(|track| seen.insert(track.id.clone()));
    tracks
}

fn has(tracks: &[Arc<Track>], id: &str) -> bool {
    tracks.iter().any(|track| track.id == id)
}

fn find(tracks: &[Arc<Track>], id: &str) -> Option<Arc<Track>> {
    tracks.iter().find(|track| track.id == id).map(Arc::clone)
}

fn without(tracks: &[Arc<Track>], id: &str) -> Tracks {
    tracks
        .iter()
        .filter(|track| track.id != id)
        .map(Arc::clone)
        .collect()
}

#[cfg(test)]
mod tests;
