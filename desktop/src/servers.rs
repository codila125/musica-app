//! Music on a server: Jellyfin, and Subsonic servers such as Navidrome.

mod address;
mod cache;
mod connection;
mod jellyfin;
mod lyrics;
mod request;
mod subsonic;

pub use address::{
    INSECURE_HTTP_MESSAGE, INSECURE_HTTP_TITLE, needs_insecure_warning, validate_server_url,
};
pub use connection::{ConnectError, Connected, Connection, Credentials, connect, reconnect};

use crate::music::SourceError;
use crate::platform::network::{Method, Request};

const MAX_PICTURE_BYTES: u64 = 16 * 1024 * 1024;

/// A picture, such as a cover, from an `http(s)://` address that may carry a login.
pub fn fetch_bytes(url: &str) -> Result<Vec<u8>, SourceError> {
    let picture = Request {
        method: Method::Get,
        url,
        headers: &[],
        body: &[],
        timeout: request::REQUEST_TIMEOUT,
        max_bytes: MAX_PICTURE_BYTES,
    };
    Ok(request::exchange(&picture)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::network::test_server::{Canned, TestServer};

    #[test]
    fn fetches_a_picture() {
        // Given a server with a cover
        let server = TestServer::answering(|_| Canned::new(200, "picture"));

        // When it is fetched
        let bytes = fetch_bytes(&server.url());

        // Then its bytes arrive
        assert_eq!(bytes, Ok(b"picture".to_vec()));
    }

    #[test]
    fn says_why_a_picture_did_not_arrive() {
        // Given a server that refuses and one that is gone
        let server = TestServer::answering(|_| Canned::new(403, ""));
        let gone = TestServer::answering(|_| Canned::new(200, "")).url();

        // When a cover is asked from each
        let answers = [fetch_bytes(&server.url()), fetch_bytes(&gone)];

        // Then the two are told apart
        assert_eq!(
            answers,
            [
                Err(SourceError::Unauthorized),
                Err(SourceError::Unreachable)
            ]
        );
    }
}

#[cfg(test)]
#[cfg(feature = "live-servers")]
mod live_tests;
