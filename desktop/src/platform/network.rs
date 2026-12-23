//! One HTTP exchange at a time, over rustls with the certificates the computer trusts.

#[cfg(test)]
pub mod test_server;

use std::fmt;
use std::sync::{Arc, LazyLock};
use std::time::Duration;

use ureq::Agent;
use ureq::config::RedirectAuthHeaders;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
/// A server may need a while before the first byte, when it has to convert a track.
pub const ANSWER_TIMEOUT: Duration = Duration::from_secs(30);
/// How long a connection may stay silent before it counts as dropped.
pub const SILENCE_TIMEOUT: Duration = Duration::from_secs(15);

static AGENT: LazyLock<Agent> = LazyLock::new(|| {
    let tls = TlsConfig::builder()
        .provider(TlsProvider::Rustls)
        .root_certs(RootCerts::PlatformVerifier)
        .unversioned_rustls_crypto_provider(Arc::new(crypto_provider()))
        .build();
    Agent::config_builder()
        .tls_config(tls)
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .user_agent("Musica")
        .redirect_auth_headers(RedirectAuthHeaders::SameHost)
        .http_status_as_error(false)
        .build()
        .into()
});

#[expect(
    deprecated,
    reason = "rustls prefers aws-lc for post-quantum keys; ring needs no C toolchain or new licence"
)]
fn crypto_provider() -> rustls::crypto::CryptoProvider {
    rustls::crypto::ring::default_provider()
}

/// The one set of connections every request shares.
pub fn agent() -> &'static Agent {
    &AGENT
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    Get,
    Post,
    Delete,
}

/// What to send and how long to wait for the whole answer.
pub struct Request<'a> {
    pub method: Method,
    /// May carry a login. Never log it.
    pub url: &'a str,
    pub headers: &'a [(&'a str, &'a str)],
    /// Empty for no body.
    pub body: &'a [u8],
    pub timeout: Duration,
    pub max_bytes: u64,
}

impl fmt::Debug for Request<'_> {
    /// Leaves out the address, headers and body, which can carry a login.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Request")
            .field("method", &self.method)
            .finish_non_exhaustive()
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Reply {
    pub status: u16,
    pub body: Vec<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NetworkError {
    /// Nothing answered in time, or the address could not be asked at all.
    NoAnswer,
    /// The server sent the request elsewhere in a way that cannot be followed.
    Moved,
    /// The answer was larger than `max_bytes`.
    TooLarge,
}

pub fn send(request: &Request<'_>) -> Result<Reply, NetworkError> {
    let method = match request.method {
        Method::Get => "GET",
        Method::Post => "POST",
        Method::Delete => "DELETE",
    };
    let mut builder = ureq::http::Request::builder()
        .method(method)
        .uri(request.url);
    for (name, value) in request.headers {
        builder = builder.header(*name, *value);
    }
    // The causes are dropped because their text can hold the address and its login.
    let Ok(message) = builder.body(request.body) else {
        return Err(NetworkError::NoAnswer);
    };
    let message = agent()
        .configure_request(message)
        .timeout_global(Some(request.timeout))
        .allow_non_standard_methods(true)
        .build();
    let mut response = match agent().run(message) {
        Ok(response) => response,
        Err(ureq::Error::RedirectFailed) => return Err(NetworkError::Moved),
        Err(_) => return Err(NetworkError::NoAnswer),
    };
    let status = response.status().as_u16();
    let limited = response.body_mut().with_config().limit(request.max_bytes);
    match limited.read_to_vec() {
        Ok(body) => Ok(Reply { status, body }),
        Err(ureq::Error::BodyExceedsLimit(_)) => Err(NetworkError::TooLarge),
        Err(_) => Err(NetworkError::NoAnswer),
    }
}

#[cfg(test)]
mod tests {
    use super::test_server::{Canned, TestServer};
    use super::*;

    fn get(url: &str, max_bytes: u64) -> Result<Reply, NetworkError> {
        send(&Request {
            method: Method::Get,
            url,
            headers: &[("X-Test", "yes")],
            body: &[],
            timeout: Duration::from_secs(5),
            max_bytes,
        })
    }

    #[test]
    fn hands_back_the_status_and_body_of_any_answer() {
        // Given a server that refuses
        let server = TestServer::answering(|_| Canned::new(418, "short and stout"));

        // When it is asked
        let reply = get(&server.url(), 100).unwrap();

        // Then the refusal is an answer, not a failure
        assert_eq!(
            (reply.status, reply.body),
            (418, b"short and stout".to_vec())
        );
        assert_eq!(server.requests()[0].header("x-test"), Some("yes"));
    }

    #[test]
    fn tells_a_login_that_was_sent_elsewhere_from_no_answer() {
        // Given a server that only takes requests at another address
        let server = TestServer::answering(|_| Canned::new(308, "").leading_to("https://host/"));

        // When something is posted to it
        let reply = send(&Request {
            method: Method::Post,
            url: &server.url(),
            headers: &[],
            body: b"login",
            timeout: Duration::from_secs(5),
            max_bytes: 100,
        });

        // Then it says that the address is another
        assert_eq!(reply, Err(NetworkError::Moved));
    }

    #[test]
    fn stops_reading_an_answer_larger_than_the_cap() {
        // Given a long answer
        let server = TestServer::answering(|_| Canned::new(200, "0123456789"));

        // When only four bytes are allowed
        let reply = get(&server.url(), 4);

        // Then it is turned down
        assert_eq!(reply, Err(NetworkError::TooLarge));
    }

    #[test]
    fn reports_no_answer_when_nothing_listens() {
        // Given an address whose listener is gone
        let url = TestServer::answering(|_| Canned::new(200, "")).url();

        // When it is asked
        let reply = get(&url, 100);

        // Then there is no answer
        assert_eq!(reply, Err(NetworkError::NoAnswer));
    }
}
