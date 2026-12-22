//! Where Musica keeps its files, and how it writes them without ever leaving half of one.

use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{self, Write as _};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde::de::DeserializeOwned;
use sha2::{Digest as _, Sha256};

use super::fetch::{percent_decode, percent_encode};

pub const APPLICATION_ID: &str = "np.com.psbaral.musica.desktop";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Paths {
    pub config: PathBuf,
    pub data: PathBuf,
    pub cache: PathBuf,
}

/// Which system's habits decide the folders.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layout {
    MacOs,
    Xdg,
}

impl Paths {
    /// The real folders, or `None` when the system does not say where home is.
    pub fn system() -> Option<Self> {
        let home = std::env::var_os("HOME").filter(|home| !home.is_empty())?;
        let layout = if cfg!(target_os = "macos") {
            Layout::MacOs
        } else {
            Layout::Xdg
        };
        Some(Self::for_home(Path::new(&home), layout, |name| {
            std::env::var_os(name)
        }))
    }

    /// The folders below `home`; `variable` answers for the XDG environment variables.
    pub fn for_home(
        home: &Path,
        layout: Layout,
        variable: impl Fn(&str) -> Option<OsString>,
    ) -> Self {
        let folder = |name: &str, fallback: &str| {
            let base = match layout {
                Layout::MacOs => home.join(fallback),
                // The XDG rules say to ignore a relative value.
                Layout::Xdg => variable(name)
                    .map(PathBuf::from)
                    .filter(|path| path.is_absolute())
                    .unwrap_or_else(|| home.join(fallback)),
            };
            base.join(APPLICATION_ID)
        };
        match layout {
            Layout::MacOs => {
                let support = folder("", "Library/Application Support");
                Self {
                    config: support.clone(),
                    data: support,
                    cache: folder("", "Library/Caches"),
                }
            }
            Layout::Xdg => Self {
                config: folder("XDG_CONFIG_HOME", ".config"),
                data: folder("XDG_DATA_HOME", ".local/share"),
                cache: folder("XDG_CACHE_HOME", ".cache"),
            },
        }
    }

    /// All three folders inside `root`, away from the real ones.
    pub fn under(root: &Path) -> Self {
        Self {
            config: root.join("config"),
            data: root.join("data"),
            cache: root.join("cache"),
        }
    }
}

/// A stable hexadecimal name for `bytes`, the same on every computer and release.
pub fn digest(bytes: &[u8]) -> String {
    let mut name = String::new();
    for byte in Sha256::digest(bytes) {
        for half in [byte >> 4, byte & 0xf] {
            name.extend(char::from_digit(u32::from(half), 16));
        }
    }
    name
}

/// The `file://` address of an absolute path.
pub fn file_uri(path: &Path) -> String {
    let encoded: Vec<String> = path
        .as_os_str()
        .as_encoded_bytes()
        .split(|byte| *byte == b'/')
        .map(percent_encode)
        .collect();
    format!("file://{}", encoded.join("/"))
}

/// The path a `file://` address names, or `None` for any other address.
pub fn file_path(uri: &str) -> Option<PathBuf> {
    let encoded = uri.strip_prefix("file://")?;
    let encoded = encoded.strip_prefix("localhost").unwrap_or(encoded);
    Some(PathBuf::from(os_string(percent_decode(encoded))))
}

#[cfg(unix)]
fn os_string(bytes: Vec<u8>) -> OsString {
    std::os::unix::ffi::OsStringExt::from_vec(bytes)
}

#[cfg(not(unix))]
fn os_string(bytes: Vec<u8>) -> OsString {
    String::from_utf8_lossy(&bytes).into_owned().into()
}

/// Replaces `path` with `bytes` in one step, creating its folder first.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let number = NEXT.fetch_add(1, Ordering::Relaxed);
    let temporary = sibling(path, &format!("tmp-{}-{number}", std::process::id()));
    let written = File::create(&temporary).and_then(|mut file| {
        file.write_all(bytes)?;
        file.sync_all()?;
        fs::rename(&temporary, path)
    });
    if written.is_err() {
        remove_if_present(&temporary)?;
    }
    written
}

pub fn write_json<T: Serialize + ?Sized>(path: &Path, value: &T) -> io::Result<()> {
    write_atomic(path, &serde_json::to_vec_pretty(value)?)
}

/// What a JSON file held.
#[derive(Debug, PartialEq, Eq)]
pub enum Stored<T> {
    Missing,
    Found(T),
    /// It could not be understood, and now lives beside its old place.
    Damaged,
}

/// Reads a JSON file. A damaged one is moved aside so that no later write can destroy it.
/// An error means the file must be left alone.
pub fn read_json<T: DeserializeOwned>(path: &Path) -> io::Result<Stored<T>> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Stored::Missing),
        Err(error) => return Err(error),
    };
    match serde_json::from_slice(&bytes) {
        Ok(value) => Ok(Stored::Found(value)),
        Err(error) => {
            log::warn!("a saved file is damaged and was kept aside: {error}");
            fs::rename(path, aside(path))?;
            Ok(Stored::Damaged)
        }
    }
}

/// A new name beside `path` for keeping a damaged copy.
pub fn aside(path: &Path) -> PathBuf {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_nanos());
    sibling(path, &format!("damaged-{seconds}"))
}

/// `path` with `.suffix` added after its whole name.
pub fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".");
    name.push(suffix);
    PathBuf::from(name)
}

pub fn remove_if_present(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// A folder of its own for one test, removed when the test ends.
#[cfg(test)]
#[derive(Debug)]
pub struct TestFolder(PathBuf);

#[cfg(test)]
impl TestFolder {
    pub fn new() -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let number = NEXT.fetch_add(1, Ordering::Relaxed);
        let path =
        // Tests only.
        // nosemgrep: rust.lang.security.temp-dir.temp-dir
            std::env::temp_dir().join(format!("musica-test-{}-{number}", std::process::id()));
        fs::create_dir_all(&path).expect("the temporary folder is writable");
        Self(path)
    }

    pub fn path(&self) -> &Path {
        &self.0
    }
}

#[cfg(test)]
impl Drop for TestFolder {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.0) {
            log::warn!("could not remove a test folder: {error}");
        }
    }
}

#[cfg(test)]
mod tests;
