//! What works on the disk, the keychain and the network, shared with worker threads.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::downloads::Downloads;
use crate::local_library::LocalLibrary;
use crate::lyrics::LyricsFinder;
use crate::platform::fetch::Fetch;
use crate::platform::keychain::SecretStore;
use crate::platform::paths::Paths;
use crate::preferences::{Preferences, PreferencesFile};

/// Every one of these blocks, so use them from [`crate::executor::Executor::run`].
#[derive(Clone, Debug)]
pub struct Services {
    pub preferences: Arc<PreferencesStore>,
    pub secrets: Arc<dyn SecretStore>,
    pub downloads: Arc<Downloads>,
    pub local_library: Arc<LocalLibrary>,
    pub lyrics: Arc<LyricsFinder>,
    pub fetch: Arc<dyn Fetch>,
    pub data_folder: PathBuf,
}

impl Services {
    pub fn open(paths: &Paths, fetch: &Arc<dyn Fetch>, secrets: Arc<dyn SecretStore>) -> Self {
        Self {
            preferences: Arc::new(PreferencesStore::open(paths)),
            downloads: Arc::new(Downloads::new(
                paths,
                Arc::clone(fetch),
                Arc::clone(&secrets),
            )),
            local_library: Arc::new(LocalLibrary::open(paths)),
            lyrics: Arc::new(LyricsFinder::new(paths, Arc::clone(fetch))),
            fetch: Arc::clone(fetch),
            secrets,
            data_folder: paths.data.clone(),
        }
    }
}

/// Saves preferences in the order they changed, however the worker threads take turns.
#[derive(Debug)]
pub struct PreferencesStore {
    file: Mutex<PreferencesFile>,
    latest: Mutex<Preferences>,
}

/// A thread that panicked while holding one of these left nothing half changed.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl PreferencesStore {
    fn open(paths: &Paths) -> Self {
        let (file, preferences) = PreferencesFile::open(paths);
        Self {
            file: Mutex::new(file),
            latest: Mutex::new(preferences),
        }
    }

    pub fn latest(&self) -> Preferences {
        lock(&self.latest).clone()
    }

    /// Remembers what to write next. Never blocks for long.
    pub fn keep(&self, preferences: &Preferences) {
        lock(&self.latest).clone_from(preferences);
    }

    /// Writes the newest preferences. Blocks.
    pub fn write(&self) {
        let file = lock(&self.file);
        // Read only once the file is ours, so an older change can never overwrite a newer one.
        let preferences = self.latest();
        if let Err(error) = file.save(&preferences) {
            log::warn!("could not save the preferences: {error}");
        }
    }
}
