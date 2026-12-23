//! The part of a download that is kept in memory, shared by the thread that fills it and the one
//! that reads.

use std::collections::VecDeque;
use std::sync::{Condvar, Mutex, MutexGuard};

use super::super::units::{count, index, locked};

/// How far a download runs ahead of what is played: over a minute of MP3, half of one of FLAC.
const MOST_AHEAD: u64 = 3 * 1024 * 1024;
/// Kept for small jumps back. Together with what is ahead it fits into four megabytes.
const MOST_BEHIND: u64 = 512 * 1024;
/// A jump this far past the last byte waits for it; a new request would take longer.
const WORTH_WAITING: u64 = 256 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Progress {
    Loading,
    Complete,
    Lost,
}

pub struct Window {
    /// Offset in the track of the first byte in `bytes`.
    start: u64,
    bytes: VecDeque<u8>,
    read_at: u64,
    pub progress: Progress,
    /// Counts restarts, so that a thread filling an older window notices and stops.
    pub run: u64,
}

impl Window {
    const fn new() -> Self {
        Self {
            start: 0,
            bytes: VecDeque::new(),
            read_at: 0,
            progress: Progress::Loading,
            run: 0,
        }
    }

    pub fn end(&self) -> u64 {
        self.start + count(self.bytes.len())
    }

    /// Moves the reading position if that position is here, or about to be.
    pub fn move_to(&mut self, position: u64) -> bool {
        let is_near = self.start <= position && position <= self.end() + WORTH_WAITING;
        if is_near {
            self.read_at = position;
        }
        is_near
    }

    /// Starts over at `position`, and returns the number of the new run.
    pub fn restart(&mut self, position: u64) -> u64 {
        *self = Self {
            start: position,
            read_at: position,
            run: self.run + 1,
            ..Self::new()
        };
        self.run
    }

    /// Copies what is here from the reading position on.
    pub fn read(&mut self, buffer: &mut [u8]) -> usize {
        let start = index(self.read_at.saturating_sub(self.start)).min(self.bytes.len());
        let length = buffer.len().min(self.bytes.len() - start);
        for (to, from) in buffer
            .iter_mut()
            .zip(self.bytes.range(start..start + length))
        {
            *to = *from;
        }
        self.read_at += count(length);
        length
    }

    fn is_full(&self) -> bool {
        self.end() >= self.read_at + MOST_AHEAD
    }

    fn append(&mut self, bytes: &[u8]) {
        self.bytes.extend(bytes);
        let old = self
            .read_at
            .saturating_sub(MOST_BEHIND)
            .saturating_sub(self.start);
        let old = index(old).min(self.bytes.len());
        self.bytes.drain(..old);
        self.start += count(old);
    }
}

pub struct SharedWindow {
    window: Mutex<Window>,
    pub changed: Condvar,
}

impl SharedWindow {
    pub const fn new() -> Self {
        Self {
            window: Mutex::new(Window::new()),
            changed: Condvar::new(),
        }
    }

    pub fn lock(&self) -> MutexGuard<'_, Window> {
        locked(&self.window)
    }

    /// Adds bytes once there is room. Says whether run number `run` is still the wanted one.
    pub fn append(&self, run: u64, bytes: &[u8]) -> bool {
        let mut window = self.lock();
        while window.run == run && window.is_full() {
            window = self
                .changed
                .wait(window)
                .unwrap_or_else(std::sync::PoisonError::into_inner);
        }
        if window.run != run {
            return false;
        }
        window.append(bytes);
        drop(window);
        self.changed.notify_all();
        true
    }

    pub fn set_progress(&self, run: u64, progress: Progress) {
        let mut window = self.lock();
        if window.run == run {
            window.progress = progress;
        }
        drop(window);
        self.changed.notify_all();
    }

    pub fn is_current(&self, run: u64) -> bool {
        self.lock().run == run
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_memory_bounded() {
        // Given a window that was read far into
        let mut window = Window::new();
        window.append(&vec![1; 3 * 1024 * 1024]);
        window.move_to(3 * 1024 * 1024);

        // When more arrives
        window.append(&[2; 1024]);

        // Then only a little before the reading position stays
        assert_eq!(window.start, 3 * 1024 * 1024 - MOST_BEHIND);
        assert_eq!(count(window.bytes.len()), MOST_BEHIND + 1024);
    }

    #[test]
    fn is_full_when_far_enough_ahead() {
        // Given a window at the start of a track
        let mut window = Window::new();

        // When all that may be ahead has arrived unread
        window.append(&vec![1; index(MOST_AHEAD)]);

        // Then the download has to wait until some of it is played
        assert!(window.is_full());
        assert_eq!(window.read(&mut [0; 16]), 16);
        assert!(!window.is_full());
    }

    #[test]
    fn moves_only_where_bytes_are_or_soon_will_be() {
        // Given a window over bytes 100 to 200
        let mut window = Window::new();
        window.restart(100);
        window.append(&[7; 100]);

        // When other positions are asked for
        let answers = [150, 99, 200 + WORTH_WAITING, 201 + WORTH_WAITING]
            .map(|position| window.move_to(position));

        // Then it moves to the near ones and refuses the rest
        assert_eq!(answers, [true, false, true, false]);
    }
}
