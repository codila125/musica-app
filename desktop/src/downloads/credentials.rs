//! Keeps server logins out of the plain downloads file: blanked there, held in the keychain.

use std::collections::BTreeMap;

use crate::music::Track;
use crate::platform::keychain::SecretStore;

const CREDENTIALS_KEY: &str = "downloads.credentials";
/// The query parameters that carry a Jellyfin or Subsonic login.
const CREDENTIAL_PARAMETERS: [&str; 3] = ["ApiKey", "t", "s"];

type AccountCredentials = BTreeMap<String, String>;
/// Login parameters by server account, exactly as they appear in the account's addresses.
type DownloadCredentials = BTreeMap<String, AccountCredentials>;

/// The server and user an address belongs to; `None` for anything but a server.
fn account_key(url: &str) -> Option<String> {
    let (scheme, rest) = url.split_once("://")?;
    let host = rest.split(['/', '?', '#']).next()?;
    if !matches!(scheme, "http" | "https") || host.is_empty() {
        return None;
    }
    let user = parameters(url)
        .find(|(name, _)| *name == "u")
        .map_or("", |(_, value)| value);
    Some(format!("{scheme}://{host}|{user}"))
}

fn query(url: &str) -> Option<&str> {
    let before_fragment = url.split('#').next()?;
    before_fragment.split_once('?').map(|(_, query)| query)
}

fn parameters(url: &str) -> impl Iterator<Item = (&str, &str)> {
    query(url)
        .into_iter()
        .flat_map(|query| query.split('&'))
        .filter_map(|pair| pair.split_once('='))
}

/// `url` with each login parameter's value replaced by what `value` answers.
fn replace_logins(url: &str, value: impl Fn(&str, &str) -> String) -> String {
    let Some(old) = query(url) else {
        return url.to_owned();
    };
    let new: Vec<String> = old
        .split('&')
        .map(|pair| match pair.split_once('=') {
            Some((name, current)) if CREDENTIAL_PARAMETERS.contains(&name) => {
                format!("{name}={}", value(name, current))
            }
            _ => pair.to_owned(),
        })
        .collect();
    url.replacen(old, &new.join("&"), 1)
}

fn map_urls(track: &Track, transform: impl Fn(&str) -> String) -> Track {
    Track {
        uri: transform(&track.uri),
        artwork_url: track.artwork_url.as_deref().map(&transform),
        lyrics_uri: track.lyrics_uri.as_deref().map(&transform),
        ..track.clone()
    }
}

fn blank(url: &str) -> String {
    if account_key(url).is_none() {
        return url.to_owned();
    }
    replace_logins(url, |_, _| String::new())
}

/// Filled in place, so the address matches the original again.
fn fill(url: &str, credentials: &DownloadCredentials) -> String {
    let Some(account) = account_key(url).and_then(|key| credentials.get(&key)) else {
        return url.to_owned();
    };
    replace_logins(url, |name, current| {
        if current.is_empty() {
            account.get(name).cloned().unwrap_or_default()
        } else {
            current.to_owned()
        }
    })
}

/// `track` with its login blanked out, safe to keep in a plain file.
pub fn without_credentials(track: &Track) -> Track {
    map_urls(track, blank)
}

pub fn has_credentials(track: &Track) -> bool {
    without_credentials(track) != *track
}

fn stored(secrets: &dyn SecretStore) -> Option<(Option<String>, DownloadCredentials)> {
    let text = match secrets.read(CREDENTIALS_KEY) {
        Ok(text) => text,
        Err(error) => {
            log::warn!("the logins of downloads could not be read: {error}");
            return None;
        }
    };
    let parsed = text.as_deref().map(serde_json::from_str);
    let credentials = match parsed {
        Some(Ok(credentials)) => credentials,
        Some(Err(error)) => {
            log::warn!("the stored logins of downloads are damaged: {error}");
            DownloadCredentials::new()
        }
        None => DownloadCredentials::new(),
    };
    Some((text, credentials))
}

/// Puts the logins held in the keychain back into `tracks`. Without them the audio still plays.
pub fn restore(tracks: &[Track], secrets: &dyn SecretStore) -> Vec<Track> {
    let credentials = stored(secrets).map(|(_, credentials)| credentials);
    let credentials = credentials.unwrap_or_default();
    tracks
        .iter()
        .map(|track| map_urls(track, |url| fill(url, &credentials)))
        .collect()
}

/// The logins `tracks` need: their own where present, otherwise the ones already stored.
fn needed(tracks: &[Track], stored: &DownloadCredentials) -> DownloadCredentials {
    let mut needed = DownloadCredentials::new();
    for track in tracks {
        let Some(key) = account_key(&track.uri) else {
            continue;
        };
        let mut account = needed
            .get(&key)
            .or_else(|| stored.get(&key))
            .cloned()
            .unwrap_or_default();
        let own = parameters(&track.uri)
            .filter(|(name, value)| CREDENTIAL_PARAMETERS.contains(name) && !value.is_empty());
        account.extend(own.map(|(name, value)| (name.to_owned(), value.to_owned())));
        if !account.is_empty() {
            needed.insert(key, account);
        }
    }
    needed
}

/// Keeps the logins `tracks` need in the keychain and drops those no download uses.
pub fn save(tracks: &[Track], secrets: &dyn SecretStore) {
    change(secrets, |credentials| needed(tracks, &credentials));
}

/// Drops the logins of the accounts `tracks` belong to.
pub fn forget(tracks: &[Track], secrets: &dyn SecretStore) {
    change(secrets, |mut credentials| {
        for account in tracks.iter().filter_map(|track| account_key(&track.uri)) {
            credentials.remove(&account);
        }
        credentials
    });
}

fn change(
    secrets: &dyn SecretStore,
    change: impl FnOnce(DownloadCredentials) -> DownloadCredentials,
) {
    let Some((text, credentials)) = stored(secrets) else {
        return;
    };
    let next = serde_json::json!(change(credentials)).to_string();
    if next == text.as_deref().unwrap_or("{}") {
        return;
    }
    if let Err(error) = secrets.write(CREDENTIALS_KEY, &next) {
        log::warn!("the logins of downloads could not be saved: {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::downloads::testing::{jellyfin_track, subsonic_track};
    use crate::platform::keychain::Keychain;

    #[test]
    fn blanks_every_token_and_nothing_else() {
        // Given a Subsonic song
        let track = subsonic_track();

        // When its login is blanked
        let safe = without_credentials(&track);

        // Then the user stays and the token and salt are gone
        assert_eq!(
            safe.uri,
            "https://sonic.example.com/rest/stream.view?id=1&u=sam&t=&s=&v=1.16.1"
        );
        assert!(!format!("{safe:?}").contains("secret"));
        assert!(has_credentials(&track) && !has_credentials(&safe));
    }

    #[test]
    fn restores_the_exact_addresses() {
        // Given saved logins for two kinds of server
        let secrets = Keychain::memory();
        let tracks = [jellyfin_track(), subsonic_track()];
        save(&tracks, &secrets);

        // When the blanked songs are read back
        let blanked: Vec<Track> = tracks.iter().map(without_credentials).collect();
        let restored = restore(&blanked, &secrets);

        // Then covers and lyrics point at the authenticated addresses again
        assert_eq!(restored, tracks);
    }

    #[test]
    fn forgets_a_login_no_download_uses() {
        // Given logins for two servers
        let secrets = Keychain::memory();
        save(&[jellyfin_track(), subsonic_track()], &secrets);

        // When only the Subsonic song is left
        save(&[subsonic_track()], &secrets);

        // Then the Jellyfin token is gone
        let text = secrets
            .read(CREDENTIALS_KEY)
            .expect("readable")
            .expect("stored");
        assert!(!text.contains("jellyfin-secret") && text.contains("subsonic-secret"));
    }

    #[test]
    fn leaves_songs_usable_when_the_stored_logins_are_damaged() {
        // Given a damaged keychain entry
        let secrets = Keychain::memory();
        secrets.write(CREDENTIALS_KEY, "{invalid").expect("written");

        // When a blanked song is restored
        let blanked = without_credentials(&jellyfin_track());
        let restored = restore(std::slice::from_ref(&blanked), &secrets);

        // Then it is still there, without its login
        assert_eq!(restored, [blanked]);
    }

    #[test]
    fn leaves_local_files_alone() {
        // Given a local file whose name looks like a query
        let track = Track {
            uri: "file:///music/a.mp3?t=1".to_owned(),
            ..Track::default()
        };

        // When it is blanked
        let safe = without_credentials(&track);

        // Then nothing changes
        assert_eq!(safe, track);
    }
}
