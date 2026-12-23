//! Server addresses as typed, and whether plain HTTP to one is private.

use std::fmt;
use std::net::{Ipv4Addr, Ipv6Addr};

use url::{Host, Url};

/// The warning shown before a login goes over plain HTTP outside the local network.
pub const INSECURE_HTTP_TITLE: &str = "This connection isn’t private";
pub const INSECURE_HTTP_MESSAGE: &str = "Others on the network could read your login and music. \
     Use https:// if your server supports it.";

const LOCAL_SUFFIXES: [&str; 3] = [".local", ".lan", ".home.arpa"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AddressError {
    Invalid,
    UnsupportedScheme,
    EmbeddedCredentials,
}

impl fmt::Display for AddressError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Invalid => "Enter a server address like https://music.example.com",
            Self::UnsupportedScheme => "Only http:// and https:// server addresses are supported.",
            Self::EmbeddedCredentials => {
                "Remove the username and password from the address and enter them in the login \
                 fields instead."
            }
        })
    }
}

impl std::error::Error for AddressError {}

/// The address as it is stored: with a scheme, without a trailing slash, query or fragment.
pub fn validate_server_url(raw: &str) -> Result<String, AddressError> {
    let trimmed = raw.trim();
    let with_scheme = if has_scheme(trimmed) {
        trimmed.to_owned()
    } else {
        format!("https://{trimmed}")
    };
    let Ok(parsed) = Url::parse(&with_scheme) else {
        return Err(AddressError::Invalid);
    };
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(AddressError::UnsupportedScheme);
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AddressError::EmbeddedCredentials);
    }
    let Some(host) = parsed.host_str() else {
        return Err(AddressError::Invalid);
    };
    let port = parsed
        .port()
        .map_or_else(String::new, |port| format!(":{port}"));
    let path = parsed.path().trim_end_matches('/');
    Ok(format!("{}://{host}{port}{path}", parsed.scheme()))
}

fn has_scheme(address: &str) -> bool {
    address.split_once("://").is_some_and(|(scheme, _)| {
        scheme.starts_with(|first: char| first.is_ascii_alphabetic())
            && scheme
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "+.-".contains(c))
    })
}

/// Whether the typed address would send the login in the clear across the internet.
pub fn needs_insecure_warning(raw: &str) -> bool {
    validate_server_url(raw).is_ok_and(|url| url.starts_with("http:") && !is_local_server_url(&url))
}

/// Whether a validated address points at the local network rather than the internet.
fn is_local_server_url(url: &str) -> bool {
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    match parsed.host() {
        Some(Host::Ipv4(address)) => is_private_ipv4(address),
        Some(Host::Ipv6(address)) => is_local_ipv6(address),
        Some(Host::Domain(name)) => {
            name == "localhost"
                || !name.contains('.')
                || LOCAL_SUFFIXES.iter().any(|suffix| name.ends_with(suffix))
        }
        None => false,
    }
}

fn is_private_ipv4(address: Ipv4Addr) -> bool {
    let [first, second, ..] = address.octets();
    // 100.64.0.0/10 is what Tailscale and carrier networks hand out.
    address.is_private()
        || address.is_loopback()
        || address.is_link_local()
        || (first == 100 && (64..=127).contains(&second))
}

const fn is_local_ipv6(address: Ipv6Addr) -> bool {
    address.is_loopback() || address.is_unique_local() || address.is_unicast_link_local()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_addresses_in_one_shape() {
        // Given addresses as people type them
        let typed = [
            ("https://jelly.example.com/", "https://jelly.example.com"),
            ("jelly.example.com", "https://jelly.example.com"),
            ("  http://192.168.1.5:8096  ", "http://192.168.1.5:8096"),
            (
                "https://host.example.com/jellyfin/",
                "https://host.example.com/jellyfin",
            ),
            (
                "https://host.example.com/jellyfin?token=abc#top",
                "https://host.example.com/jellyfin",
            ),
            ("music.example.com:4533", "https://music.example.com:4533"),
            ("HTTPS://Music.Example.com:443", "https://music.example.com"),
        ];

        // When each is checked
        let stored = typed.map(|(raw, _)| validate_server_url(raw));

        // Then it takes the stored shape
        assert_eq!(stored, typed.map(|(_, url)| Ok(url.to_owned())));
    }

    #[test]
    fn says_why_an_address_cannot_be_used() {
        // Given addresses that cannot be used
        let typed = [
            ("   ", AddressError::Invalid),
            ("http://exa mple.com", AddressError::Invalid),
            ("https://", AddressError::Invalid),
            ("ftp://files.example.com", AddressError::UnsupportedScheme),
            (
                "https://ana:secret@music.example.com",
                AddressError::EmbeddedCredentials,
            ),
            (
                "https://ana@music.example.com",
                AddressError::EmbeddedCredentials,
            ),
        ];

        // When each is checked
        let answers = typed.map(|(raw, _)| validate_server_url(raw));

        // Then each names its problem
        assert_eq!(answers, typed.map(|(_, error)| Err(error)));
        assert_eq!(
            AddressError::Invalid.to_string(),
            "Enter a server address like https://music.example.com"
        );
    }

    #[test]
    fn treats_addresses_of_the_local_network_as_local() {
        // Given local addresses
        let local = [
            "http://localhost:8096",
            "http://nas.local",
            "http://media.lan",
            "http://server.home.arpa",
            "http://nas",
            "http://127.0.0.1:4533",
            "http://10.0.0.5",
            "http://172.16.0.1",
            "http://172.31.255.254",
            "http://192.168.1.5:8096",
            "http://169.254.10.10",
            "http://100.64.0.1",
            "http://100.127.255.255",
            "http://[::1]:8096",
            "http://[fd12:3456::1]",
            "http://[fc00::1]",
            "http://[fe80::1]",
            "http://[febf::1]",
        ];

        // When each is checked
        let warned: Vec<_> = local
            .iter()
            .filter(|url| needs_insecure_warning(url))
            .collect();

        // Then none needs a warning
        assert!(warned.is_empty(), "{} were warned about", warned.len());
    }

    #[test]
    fn warns_about_plain_http_across_the_internet() {
        // Given addresses beyond the local network
        let remote = [
            "http://music.example.com",
            "http://8.8.8.8",
            "http://172.15.0.1",
            "http://172.32.0.1",
            "http://100.63.255.255",
            "http://100.128.0.1",
            "http://192.169.1.1",
            "http://169.255.0.1",
            "http://[2001:db8::1]",
            "http://[fec0::1]",
            "http://10.0.0.5.example.com",
        ];

        // When each is checked
        let quiet = remote
            .iter()
            .filter(|url| !needs_insecure_warning(url))
            .count();

        // Then all are warned about
        assert_eq!(quiet, 0);
    }

    #[test]
    fn does_not_warn_about_https_or_an_unfinished_address() {
        // Given an encrypted address and one still being typed

        // When each is checked
        let warnings = [
            needs_insecure_warning("music.example.com"),
            needs_insecure_warning("http://"),
        ];

        // Then neither is warned about
        assert_eq!(warnings, [false, false]);
    }
}
