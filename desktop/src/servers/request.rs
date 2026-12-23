//! Asking a server: addresses, replies, and what can go wrong.

use std::time::Duration;

use serde_json::Value;
use url::Url;

use crate::music::SourceError;
use crate::platform::network::{self, NetworkError, Request};

/// How long one request may take altogether, as the phone's platform allows.
pub const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);
/// Far above the largest playlist, far below what would exhaust memory.
const MAX_REPLY_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Failure {
    NoAnswer,
    /// The server is at another address.
    Moved,
    Status(u16),
    Unreadable,
    /// The server read the request and said no, in Subsonic's way.
    Refused {
        code: Option<i64>,
        message: Option<String>,
    },
}

impl From<Failure> for SourceError {
    fn from(failure: Failure) -> Self {
        match failure {
            Failure::NoAnswer | Failure::Moved => Self::Unreachable,
            // Subsonic's "wrong username or password" and "token login not supported".
            Failure::Status(401 | 403)
            | Failure::Refused {
                code: Some(40 | 41),
                ..
            } => Self::Unauthorized,
            Failure::Status(_) | Failure::Unreadable | Failure::Refused { .. } => {
                Self::UnexpectedResponse
            }
        }
    }
}

/// Sends `request` and hands back the body of a successful answer.
pub fn exchange(request: &Request<'_>) -> Result<Vec<u8>, Failure> {
    match network::send(request) {
        Ok(reply) if (200..300).contains(&reply.status) => Ok(reply.body),
        Ok(reply) => Err(Failure::Status(reply.status)),
        Err(NetworkError::NoAnswer) => Err(Failure::NoAnswer),
        Err(NetworkError::Moved) => Err(Failure::Moved),
        Err(NetworkError::TooLarge) => Err(Failure::Unreadable),
    }
}

/// Like [`exchange`], reading JSON. A body that is not JSON reads as `null`.
pub fn exchange_json(mut request: Request<'_>) -> Result<Value, Failure> {
    request.max_bytes = MAX_REPLY_BYTES;
    let body = exchange(&request)?;
    Ok(serde_json::from_slice(&body).unwrap_or(Value::Null))
}

/// `server_url` followed by the path `segments`, each encoded, and the `query`.
pub fn address(
    server_url: &str,
    segments: &[&str],
    query: &[(&str, &str)],
) -> Result<String, Failure> {
    let Ok(mut url) = Url::parse(server_url) else {
        return Err(Failure::NoAnswer);
    };
    if let Ok(mut path) = url.path_segments_mut() {
        path.pop_if_empty().extend(segments);
    }
    if !query.is_empty() {
        url.query_pairs_mut().extend_pairs(query);
    }
    Ok(url.into())
}

/// A string field of a JSON object.
pub fn text<'a>(record: &'a Value, name: &str) -> Option<&'a str> {
    record.get(name).and_then(Value::as_str)
}

/// A string field with something in it, without the space around it.
pub fn filled(record: &Value, name: &str) -> Option<String> {
    let value = text(record, name)?.trim();
    (!value.is_empty()).then(|| value.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_proxy_path_and_encodes_each_part() {
        // Given a server behind a path, and awkward ids
        let server = "https://host.example.com/jellyfin";

        // When an address is built
        let url = address(server, &["Items", "a/b?c"], &[("q", "x y&z")]);

        // Then nothing leaks from one part into another
        assert_eq!(
            url.as_deref(),
            Ok("https://host.example.com/jellyfin/Items/a%2Fb%3Fc?q=x+y%26z")
        );
    }

    #[test]
    fn tells_a_refused_login_from_other_failures() {
        use SourceError::{Unauthorized, UnexpectedResponse, Unreachable};

        // Given the ways a request fails
        let refused = |code| Failure::Refused {
            code: Some(code),
            message: None,
        };
        let failures = [
            Failure::NoAnswer,
            Failure::Status(401),
            Failure::Status(403),
            refused(40),
            refused(41),
            Failure::Status(500),
            refused(70),
        ];

        // When each becomes a source error
        let errors = failures.map(SourceError::from);

        // Then only a login problem asks for a new login
        assert_eq!(
            errors,
            [
                Unreachable,
                Unauthorized,
                Unauthorized,
                Unauthorized,
                Unauthorized,
                UnexpectedResponse,
                UnexpectedResponse
            ]
        );
    }
}
