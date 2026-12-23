//! The name a track's files go by.

use crate::music::Track;
use crate::platform::paths::digest;

const FALLBACK_EXTENSION: &str = "mp3";

/// The parts of an address that say which audio it is, and whose.
struct Address<'a> {
    protocol: &'a str,
    host: &'a str,
    path: &'a str,
    user: Option<&'a str>,
}

fn address(uri: &str) -> Address<'_> {
    let (protocol, rest) = uri.split_once("://").unwrap_or(("", uri));
    let rest = rest.split_once('#').map_or(rest, |(before, _)| before);
    let (location, query) = rest.split_once('?').unwrap_or((rest, ""));
    let split = location.find('/').unwrap_or(location.len());
    let (host, path) = location.split_at_checked(split).unwrap_or((location, ""));
    let user = query.split('&').find_map(|pair| pair.strip_prefix("u="));
    Address {
        protocol,
        host,
        path,
        user,
    }
}

/// Login tokens change, so only the source, the account and the track id identify the audio.
pub fn storage_key(track: &Track) -> String {
    let address = address(&track.uri);
    let identity = serde_json::json!([
        track.id,
        address.protocol.to_ascii_lowercase(),
        address.host.to_ascii_lowercase(),
        address.path,
        address.user,
    ]);
    digest(identity.to_string().as_bytes())
}

/// Players tell a local file's format by its extension, so the source's one is kept.
pub fn file_name(track: &Track) -> String {
    let extension: String = track
        .format
        .iter()
        .flat_map(|format| format.chars())
        .filter(char::is_ascii_alphanumeric)
        .map(|character| character.to_ascii_lowercase())
        .collect();
    let extension = if extension.is_empty() {
        FALLBACK_EXTENSION
    } else {
        &extension
    };
    format!("{}.{extension}", storage_key(track))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_track(id: &str, uri: &str) -> Track {
        Track {
            id: id.to_owned(),
            uri: uri.to_owned(),
            ..Track::default()
        }
    }

    #[test]
    fn keeps_the_name_when_the_login_changes() {
        // Given one song asked for with two logins
        let first = make_track("1", "https://host/rest/stream.view?u=sam&t=aaa&s=1");
        let second = make_track("1", "https://host/rest/stream.view?u=sam&t=bbb&s=2");

        // When both are named
        let names = (storage_key(&first), storage_key(&second));

        // Then the names match
        assert_eq!(names.0, names.1);
    }

    #[test]
    fn keeps_servers_accounts_and_ids_apart() {
        // Given songs that differ only in server, account or id
        let tracks = [
            make_track("a-b", "https://one.example/stream?u=sam"),
            make_track("a-b", "https://two.example/stream?u=sam"),
            make_track("a-b", "https://one.example/stream?u=kim"),
            make_track("a_b", "https://one.example/stream?u=sam"),
        ];

        // When they are named
        let mut names: Vec<String> = tracks.iter().map(storage_key).collect();
        names.sort();
        names.dedup();

        // Then every name is different
        assert_eq!(names.len(), tracks.len());
    }

    #[test]
    fn keeps_only_safe_characters_of_the_format() {
        // Given a track with an odd format and one with none
        let mut odd = make_track("1", "https://host/a");
        odd.format = Some("../FLAC".to_owned());
        let plain = make_track("1", "https://host/a");

        // When their files are named
        let names = (file_name(&odd), file_name(&plain));

        // Then the extension is clean, or the usual one
        let extension = |name: &str| name.split_once('.').map(|(_, after)| after.to_owned());
        assert_eq!(extension(&names.0).as_deref(), Some("flac"));
        assert_eq!(extension(&names.1).as_deref(), Some("mp3"));
    }
}
