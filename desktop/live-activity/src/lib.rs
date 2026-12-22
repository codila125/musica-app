//! The song that plays as a Live Activity in the macOS menu bar, from macOS 27.3 on. On older
//! systems, on Linux and in builds made without Apple's newest tools, every call does nothing.

/// What the activity shows. It never holds an address, as those carry logins.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Song<'a> {
    pub title: &'a str,
    pub artist: &'a str,
    pub position_seconds: f64,
    /// 0 when it is not known.
    pub duration_seconds: f64,
    pub is_playing: bool,
}

#[cfg(has_live_activities)]
mod bridge {
    use std::ffi::{CString, c_char};

    use super::Song;

    // SAFETY: these match the `@_cdecl` functions in `swift/Bridge.swift`. The ones marked safe
    // take nothing and can run on any thread.
    unsafe extern "C" {
        safe fn musica_live_activity_available() -> bool;
        fn musica_live_activity_show(
            title: *const c_char,
            artist: *const c_char,
            position: f64,
            duration: f64,
            is_playing: bool,
        );
        safe fn musica_live_activity_end();
    }

    /// Text for Swift, which reads up to the first zero byte.
    fn text(words: &str) -> CString {
        CString::new(words.replace('\0', "")).unwrap_or_default()
    }

    pub fn is_available() -> bool {
        musica_live_activity_available()
    }

    pub fn show(song: &Song<'_>) {
        let (title, artist) = (text(song.title), text(song.artist));
        // SAFETY: both strings end in a zero byte and outlive the call, which copies them.
        // nosemgrep: rust.lang.security.unsafe-usage.unsafe-usage
        unsafe {
            musica_live_activity_show(
                title.as_ptr(),
                artist.as_ptr(),
                song.position_seconds,
                song.duration_seconds,
                song.is_playing,
            );
        }
    }

    pub fn end() {
        musica_live_activity_end();
    }
}

#[cfg(not(has_live_activities))]
mod bridge {
    use super::Song;

    pub const fn is_available() -> bool {
        false
    }

    pub const fn show(_: &Song<'_>) {}

    pub const fn end() {}
}

/// Whether this Mac can show Live Activities and the listener has not turned them off for the app.
#[must_use]
pub fn is_available() -> bool {
    bridge::is_available()
}

/// Starts the activity or brings it up to date. macOS lets an activity start only while the app
/// is in front, so one that is refused starts the next time the app comes to the front.
pub fn show(song: &Song<'_>) {
    bridge::show(song);
}

/// Takes the activity away, waiting a moment for the system so that it also works while quitting.
pub fn end() {
    bridge::end();
}
