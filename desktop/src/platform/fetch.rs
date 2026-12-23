//! HTTP reading behind our own types, and the percent encoding addresses need.

use std::fmt;
use std::io::Read;
use std::time::Duration;

use super::network::{self, ANSWER_TIMEOUT, SILENCE_TIMEOUT};

/// One `GET`. The address may carry a login: never log it.
#[derive(Clone, Copy)]
pub struct HttpRequest<'a> {
    pub url: &'a str,
    pub headers: &'a [(&'a str, &'a str)],
    pub timeout: Timeout,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Timeout {
    /// For the whole exchange, body included.
    Whole(Duration),
    /// However long it takes, as long as the server does not fall silent: for large files.
    Silence,
}

impl fmt::Debug for HttpRequest<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("HttpRequest")
    }
}

pub struct HttpResponse {
    pub status: u16,
    /// Lowercase; empty when the server did not say.
    pub content_type: String,
    pub length: Option<u64>,
    pub body: Box<dyn Read + Send>,
}

impl fmt::Debug for HttpResponse {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("HttpResponse")
            .field("status", &self.status)
            .finish_non_exhaustive()
    }
}

/// Nothing answered, or the exchange broke off.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Unreachable;

impl fmt::Display for Unreachable {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("the server did not answer")
    }
}

impl std::error::Error for Unreachable {}

pub trait Fetch: fmt::Debug + Send + Sync {
    /// Answers with any status; only a missing answer is an error.
    fn get(&self, request: HttpRequest<'_>) -> Result<HttpResponse, Unreachable>;
}

/// Asks real servers, over the connections of [`network`](super::network).
#[derive(Clone, Copy, Debug)]
pub struct UreqFetch;

impl Fetch for UreqFetch {
    fn get(&self, request: HttpRequest<'_>) -> Result<HttpResponse, Unreachable> {
        let mut builder = network::agent().get(request.url);
        for (name, value) in request.headers {
            builder = builder.header(*name, *value);
        }
        let config = builder.config();
        let config = match request.timeout {
            Timeout::Whole(time) => config.timeout_global(Some(time)),
            Timeout::Silence => config
                .timeout_recv_response(Some(ANSWER_TIMEOUT))
                .timeout_per_read(Some(SILENCE_TIMEOUT)),
        };
        let response = config
            .build()
            .call()
            // The error can quote the address, so it is dropped on purpose.
            .map_err(|_error| Unreachable)?;
        let status = response.status().as_u16();
        let content_type = response
            .headers()
            .get("content-type")
            .and_then(|value| value.to_str().ok())
            .unwrap_or_default()
            .to_ascii_lowercase();
        let body = response.into_body();
        Ok(HttpResponse {
            status,
            content_type,
            length: body.content_length(),
            body: Box::new(body.into_reader()),
        })
    }
}

/// Encodes everything but the characters an address may always hold.
pub fn percent_encode(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|&byte| {
            if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

pub fn percent_decode(text: &str) -> Vec<u8> {
    let mut decoded = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let Some((&byte, after)) = rest.split_first() {
        let escaped = after
            .split_at_checked(2)
            .filter(|_| byte == b'%')
            .and_then(|(hex, tail)| Some((hex_byte(hex)?, tail)));
        let (value, tail) = escaped.unwrap_or((byte, after));
        decoded.push(value);
        rest = tail;
    }
    decoded
}

fn hex_byte(hex: &[u8]) -> Option<u8> {
    let text = std::str::from_utf8(hex).ok()?;
    // The parser also takes a sign, which is no part of a code.
    let is_code = hex.iter().all(u8::is_ascii_hexdigit);
    is_code.then(|| u8::from_str_radix(text, 16).ok()).flatten()
}

#[cfg(test)]
pub mod testing;

#[cfg(test)]
mod tests;
