//! Logging in to a server, and what is kept of the login afterwards.

use std::fmt;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use super::address::{AddressError, validate_server_url};
use super::cache::Cached;
use super::jellyfin::{self, Jellyfin, JellyfinConnection};
use super::request::Failure;
use super::subsonic::{self, Subsonic, SubsonicConnection};
use crate::music::{MusicSource, SourceKind, Track};

/// What the listener typed.
#[derive(Clone, Default, PartialEq, Eq)]
pub struct Credentials {
    pub server_url: String,
    pub username: String,
    pub password: String,
}

impl fmt::Debug for Credentials {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Credentials")
            .field("username", &self.username)
            .finish_non_exhaustive()
    }
}

/// A login that can be stored. It holds tokens, never the password.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Connection {
    Jellyfin(JellyfinConnection),
    Subsonic(SubsonicConnection),
}

impl Connection {
    /// For showing which server this is.
    pub fn server_url(&self) -> &str {
        match self {
            Self::Jellyfin(connection) => &connection.server_url,
            Self::Subsonic(connection) => &connection.server_url,
        }
    }

    /// Whether `track` streams from this server. Saved copies keep that address, so they count.
    pub fn serves(&self, track: &Track) -> bool {
        let rest = track.uri.strip_prefix(self.server_url());
        rest.is_some_and(|rest| rest.starts_with('/'))
    }

    /// Keep the result: it remembers playlists and favorites for a little while.
    pub fn source(&self) -> Arc<dyn MusicSource> {
        match self {
            Self::Jellyfin(connection) => Arc::new(Cached::new(Jellyfin::new(connection.clone()))),
            Self::Subsonic(connection) => Arc::new(Cached::new(Subsonic::new(connection.clone()))),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Connected {
    pub connection: Connection,
    pub track_count: usize,
}

/// Why logging in failed, worded for the listener.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ConnectError {
    Address(AddressError),
    Unreachable,
    Moved,
    /// Jellyfin turned down the username or password.
    InvalidCredentials,
    ServerStatus(u16),
    /// A Subsonic server answered the login with an HTTP error.
    LoginFailed,
    /// The Subsonic server's own words.
    Refused(String),
    InvalidSession,
    UnexpectedResponse,
    TrackCountUnavailable,
    CouldNotConnect,
}

impl fmt::Display for ConnectError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let words = match self {
            Self::Address(error) => return error.fmt(formatter),
            Self::ServerStatus(status) => {
                return write!(formatter, "Server returned {status}. Check the server URL.");
            }
            Self::Refused(message) => message,
            Self::Unreachable => "Could not reach the server. Check the URL and your network.",
            Self::Moved => "The server uses another address. Try it with https:// in front.",
            Self::InvalidCredentials => "Login failed. Check your username and password.",
            Self::LoginFailed => "Login failed. Check the server URL and your credentials.",
            Self::InvalidSession => "The saved session is no longer valid.",
            Self::UnexpectedResponse => "Unexpected response from server.",
            Self::TrackCountUnavailable => "Could not read the track count.",
            Self::CouldNotConnect => "Could not connect. Try again.",
        };
        formatter.write_str(words)
    }
}

impl std::error::Error for ConnectError {}

/// Subsonic's own numbers for a login it does not take.
const WRONG_LOGIN: i64 = 40;
const NO_TOKENS: i64 = 41;

impl ConnectError {
    /// What a failure means once a login is already in hand.
    pub(super) fn of_session(failure: &Failure) -> Self {
        match failure {
            Failure::NoAnswer => Self::Unreachable,
            Failure::Moved => Self::Moved,
            Failure::Status(401 | 403)
            | Failure::Refused {
                code: Some(WRONG_LOGIN | NO_TOKENS),
                ..
            } => Self::InvalidSession,
            Failure::Status(status) => Self::ServerStatus(*status),
            Failure::Refused {
                message: Some(message),
                ..
            } => Self::Refused(message.clone()),
            Failure::Refused { message: None, .. } | Failure::Unreadable => {
                Self::UnexpectedResponse
            }
        }
    }
}

/// Logs in and counts the library. Blocks, so call it from a worker.
pub fn connect(kind: SourceKind, credentials: &Credentials) -> Result<Connected, ConnectError> {
    let server_url = validate_server_url(&credentials.server_url).map_err(ConnectError::Address)?;
    let credentials = Credentials {
        server_url,
        ..credentials.clone()
    };
    let connection = match kind {
        SourceKind::Jellyfin => Connection::Jellyfin(jellyfin::log_in(&credentials)?),
        SourceKind::Subsonic => Connection::Subsonic(subsonic::log_in(&credentials)?),
        SourceKind::Local => return Err(ConnectError::CouldNotConnect),
    };
    let track_count = reconnect(&connection)?;
    Ok(Connected {
        connection,
        track_count,
    })
}

/// Checks that a stored login still works, and counts the library again.
pub fn reconnect(connection: &Connection) -> Result<usize, ConnectError> {
    match connection {
        Connection::Jellyfin(connection) => Jellyfin::new(connection.clone()).track_count(),
        Connection::Subsonic(connection) => Subsonic::new(connection.clone()).track_count(),
    }
}

#[cfg(test)]
pub mod tests;
