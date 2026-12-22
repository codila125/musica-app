//! Asks a server for a track, from any byte on.

use std::io::{self, Read};
use std::time::Duration;

use ureq::Body;
use ureq::http::{HeaderMap, StatusCode, header};

use crate::platform::network;

/// A server may need a while before the first byte, when it has to convert the track.
const ANSWER_TIMEOUT: Duration = Duration::from_secs(30);
/// How long a connection may stay silent before it counts as dropped.
const SILENCE_TIMEOUT: Duration = Duration::from_secs(15);

pub struct Remote {
    address: String,
}

/// An open answer, positioned at the byte asked for.
pub struct Connection {
    pub body: Box<dyn Read + Send>,
    /// The size of the whole track, when the server says so.
    pub length: Option<u64>,
    /// Whether the server can start at any byte.
    pub has_ranges: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    /// No answer, or one that says to try again.
    Retry,
    /// There is nothing to play at this address.
    Final,
    /// The byte asked for lies behind the last one.
    PastTheEnd,
}

impl Remote {
    pub fn new(address: &str) -> Self {
        Self {
            address: address.to_owned(),
        }
    }

    pub fn connect(&self, from: u64) -> Result<Connection, Refusal> {
        let request = network::agent()
            .get(&self.address)
            .header(header::RANGE, format!("bytes={from}-"))
            .header(header::ACCEPT_ENCODING, "identity")
            .config()
            .timeout_recv_response(Some(ANSWER_TIMEOUT))
            .timeout_per_read(Some(SILENCE_TIMEOUT))
            .build();
        // The error itself can hold the address, and with it a login, so only its kind is logged.
        let answer = request.call().map_err(|error| {
            log::debug!("no answer from the server: {}", describe(&error));
            if matches!(error, ureq::Error::BadUri(_) | ureq::Error::Http(_)) {
                Refusal::Final
            } else {
                Refusal::Retry
            }
        })?;
        let (parts, body) = answer.into_parts();
        match parts.status {
            StatusCode::PARTIAL_CONTENT => Ok(partial(&parts.headers, body)),
            StatusCode::OK => whole(&parts.headers, body, from),
            status => Err(refusal(status)),
        }
    }
}

const fn describe(error: &ureq::Error) -> &'static str {
    match error {
        ureq::Error::HostNotFound => "unknown host",
        ureq::Error::Timeout(_) => "timeout",
        ureq::Error::Io(_) | ureq::Error::ConnectionFailed => "connection failed",
        ureq::Error::Tls(_) | ureq::Error::Rustls(_) => "no secure connection",
        _ => "bad request or answer",
    }
}

fn refusal(status: StatusCode) -> Refusal {
    log::debug!("the server refused a track: {status}");
    match status {
        StatusCode::RANGE_NOT_SATISFIABLE => Refusal::PastTheEnd,
        StatusCode::REQUEST_TIMEOUT | StatusCode::TOO_MANY_REQUESTS => Refusal::Retry,
        _ if status.is_server_error() => Refusal::Retry,
        _ => Refusal::Final,
    }
}

fn partial(headers: &HeaderMap, body: Body) -> Connection {
    // `Content-Range: bytes 200-999/1000`; the size is `*` when the server does not know it.
    let length = text(headers, &header::CONTENT_RANGE)
        .and_then(|range| range.rsplit('/').next())
        .and_then(|size| size.trim().parse().ok());
    Connection {
        body: Box::new(body.into_reader()),
        length,
        has_ranges: true,
    }
}

/// The server sent everything from the start, so what lies before `from` is read and dropped.
fn whole(headers: &HeaderMap, body: Body, from: u64) -> Result<Connection, Refusal> {
    let length = body.content_length();
    let has_ranges = text(headers, &header::ACCEPT_RANGES) == Some("bytes");
    let mut body = body.into_reader();
    let skipped = io::copy(&mut Read::by_ref(&mut body).take(from), &mut io::sink());
    match skipped {
        Ok(skipped) if skipped == from => Ok(Connection {
            body: Box::new(body),
            length,
            has_ranges,
        }),
        Ok(_) => Err(Refusal::PastTheEnd),
        Err(error) => {
            log::debug!(
                "lost the server before the wanted position: {}",
                error.kind()
            );
            Err(Refusal::Retry)
        }
    }
}

fn text<'headers>(
    headers: &'headers HeaderMap,
    name: &header::HeaderName,
) -> Option<&'headers str> {
    headers.get(name)?.to_str().ok()
}
