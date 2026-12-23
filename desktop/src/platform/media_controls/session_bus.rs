//! Whether the bus that Linux desktops talk over is there.

use std::ffi::OsString;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};

/// `read` looks up an environment variable.
pub fn is_reachable(read: impl Fn(&str) -> Option<OsString>) -> bool {
    let Some(address) = read("DBUS_SESSION_BUS_ADDRESS").filter(|address| !address.is_empty())
    else {
        let folder = read("XDG_RUNTIME_DIR").map(PathBuf::from);
        return folder.is_some_and(|folder| answers(&folder.join("bus")));
    };
    // Several addresses can be named; the first that answers is used.
    let address = address.to_string_lossy();
    address.split(';').any(|address| {
        let path = address.strip_prefix("unix:path=");
        // Other kinds cannot be tried this simply, and are only there when set up on purpose.
        path.map_or(!address.is_empty(), |path| {
            answers(Path::new(path.split(',').next().unwrap_or(path)))
        })
    })
}

fn answers(socket: &Path) -> bool {
    UnixStream::connect(socket).is_ok()
}

#[cfg(test)]
mod tests {
    use std::os::unix::net::UnixListener;

    use super::*;
    use crate::platform::paths::TestFolder;

    #[test]
    fn finds_a_bus_that_listens() {
        // Given a bus in the runtime folder, and one whose program is gone
        let folder = TestFolder::new();
        let socket = folder.path().join("bus");
        let _bus = UnixListener::bind(&socket).unwrap();
        let gone = folder.path().join("gone");

        // When each is looked for, the way the system names it
        let named = |path: &Path| format!("unix:path={},guid=0", path.display());
        let by_address = |path: &Path| {
            let address = named(path);
            is_reachable(move |name| {
                (name == "DBUS_SESSION_BUS_ADDRESS").then(|| address.clone().into())
            })
        };
        let in_folder =
            is_reachable(|name| (name == "XDG_RUNTIME_DIR").then(|| folder.path().into()));

        // Then only the one that listens is found
        assert!(by_address(&socket) && in_folder);
        assert!(!by_address(&gone));
    }

    #[test]
    fn finds_no_bus_where_none_is_named() {
        // Given a session without one
        let nothing = |_: &str| None;

        // When it is looked for
        let is_there = is_reachable(nothing);

        // Then there is none
        assert!(!is_there);
    }
}
