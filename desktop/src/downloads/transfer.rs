//! Moving audio: two transfers at a time, saves before prefetches, one per file.

use std::collections::BTreeMap;
use std::fmt;
use std::fs::File;
use std::io::{self, Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, PoisonError};
use std::time::Duration;

use super::{DownloadError, lock};
use crate::platform::fetch::{Fetch, HttpRequest};

const MAX_TRANSFERS: usize = 2;
const TRANSFER_TIMEOUT: Duration = Duration::from_mins(10);
/// How often a waiting transfer looks whether it was cancelled.
const WAIT_STEP: Duration = Duration::from_millis(20);
const CHUNK_BYTES: usize = 64 * 1024;

#[derive(Clone, Debug, Default)]
pub struct CancelToken(Arc<AtomicBool>);

impl CancelToken {
    pub fn cancel(&self) {
        self.0.store(true, Ordering::SeqCst);
    }

    pub fn is_cancelled(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

/// How a caller stops a transfer.
#[derive(Clone, Copy)]
pub struct Control<'a> {
    cancel: &'a CancelToken,
    /// Set once a save depends on the transfer, which then ignores `cancel`.
    adopted: Option<&'a AtomicBool>,
}

impl fmt::Debug for Control<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Control")
    }
}

impl<'a> Control<'a> {
    pub const fn new(cancel: &'a CancelToken) -> Self {
        Self {
            cancel,
            adopted: None,
        }
    }

    pub(super) fn unless_adopted(self, claim: &'a Claim<'_>) -> Self {
        Self {
            adopted: Some(&claim.adopted),
            ..self
        }
    }

    fn check(&self) -> Result<(), DownloadError> {
        let is_adopted = self.adopted.is_some_and(|flag| flag.load(Ordering::SeqCst));
        if self.cancel.is_cancelled() && !is_adopted {
            return Err(DownloadError::Cancelled);
        }
        Ok(())
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Priority {
    Prefetch,
    Save,
}

#[derive(Debug, Default)]
struct Slots {
    running: usize,
    waiting_saves: usize,
    claimed: BTreeMap<String, Arc<AtomicBool>>,
}

#[derive(Debug, Default)]
pub struct Transfers {
    slots: Mutex<Slots>,
    changed: Condvar,
}

/// The only right to write one file; given back when dropped.
#[derive(Debug)]
pub struct Claim<'a> {
    transfers: &'a Transfers,
    name: String,
    adopted: Arc<AtomicBool>,
}

impl Drop for Claim<'_> {
    fn drop(&mut self) {
        lock(&self.transfers.slots).claimed.remove(&self.name);
        self.transfers.changed.notify_all();
    }
}

impl Transfers {
    /// Waits until nothing else is writing `name`.
    pub fn claim(&self, name: &str) -> Claim<'_> {
        let mut slots = lock(&self.slots);
        while slots.claimed.contains_key(name) {
            slots = self
                .changed
                .wait(slots)
                .unwrap_or_else(PoisonError::into_inner);
        }
        let adopted = Arc::<AtomicBool>::default();
        slots.claimed.insert(name.to_owned(), Arc::clone(&adopted));
        Claim {
            transfers: self,
            name: name.to_owned(),
            adopted,
        }
    }

    pub fn adopt(&self, name: &str) {
        if let Some(adopted) = lock(&self.slots).claimed.get(name) {
            adopted.store(true, Ordering::SeqCst);
        }
    }

    pub fn names(&self) -> Vec<String> {
        lock(&self.slots).claimed.keys().cloned().collect()
    }

    /// Runs `work` once one of the two transfer places is free.
    pub fn run<T>(
        &self,
        priority: Priority,
        control: &Control<'_>,
        work: impl FnOnce() -> Result<T, DownloadError>,
    ) -> Result<T, DownloadError> {
        self.enter(priority, control)?;
        let done = work();
        lock(&self.slots).running -= 1;
        self.changed.notify_all();
        done
    }

    fn enter(&self, priority: Priority, control: &Control<'_>) -> Result<(), DownloadError> {
        let mut slots = lock(&self.slots);
        let is_save = priority == Priority::Save;
        slots.waiting_saves += usize::from(is_save);
        let entered = loop {
            if let Err(error) = control.check() {
                break Err(error);
            }
            if slots.running < MAX_TRANSFERS && (is_save || slots.waiting_saves == 0) {
                slots.running += 1;
                break Ok(());
            }
            slots = self
                .changed
                .wait_timeout(slots, WAIT_STEP)
                .unwrap_or_else(PoisonError::into_inner)
                .0;
        };
        slots.waiting_saves -= usize::from(is_save);
        entered
    }
}

/// Copies `body` to a new file at `partial`, stopping when cancelled.
fn receive(
    mut body: impl Read,
    partial: &Path,
    total: Option<u64>,
    control: &Control<'_>,
) -> Result<(), DownloadError> {
    let mut file = File::create(partial)?;
    let mut chunk = vec![0; CHUNK_BYTES];
    let mut received = 0;
    loop {
        control.check()?;
        let count = match body.read(&mut chunk) {
            Ok(0) => break,
            Ok(count) => count,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => {
                log::warn!("a transfer broke off: {}", error.kind());
                return Err(DownloadError::Incomplete);
            }
        };
        file.write_all(chunk.get(..count).unwrap_or_default())?;
        received += count as u64;
    }
    if total.is_some_and(|total| total != received) || received == 0 {
        return Err(DownloadError::Incomplete);
    }
    file.sync_all()?;
    Ok(())
}

pub fn copy_file(
    source: &Path,
    partial: &Path,
    control: &Control<'_>,
) -> Result<(), DownloadError> {
    let file = File::open(source)?;
    let total = file.metadata()?.len();
    receive(file, partial, Some(total), control)
}

pub fn fetch_file(
    fetch: &dyn Fetch,
    url: &str,
    partial: &Path,
    control: &Control<'_>,
) -> Result<(), DownloadError> {
    control.check()?;
    let response = fetch
        .get(HttpRequest {
            url,
            headers: &[],
            timeout: TRANSFER_TIMEOUT,
        })
        .map_err(|_unreachable| DownloadError::Unreachable)?;
    // Subsonic reports failures as a successful answer holding XML or JSON.
    let is_message = ["json", "xml", "text/html"]
        .iter()
        .any(|kind| response.content_type.contains(kind));
    if !(200..300).contains(&response.status) || is_message {
        log::warn!("a download was refused with status {}", response.status);
        return Err(DownloadError::Refused);
    }
    receive(response.body, partial, response.length, control)
}

#[cfg(test)]
mod tests;
