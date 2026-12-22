//! Takes logins, addresses and names out of text before it leaves the computer.

const REDACTED: &str = "[redacted]";

const CREDENTIAL_KEYS: [&str; 8] = [
    "token",
    "accesstoken",
    "access_token",
    "api_key",
    "apikey",
    "password",
    "pw",
    "username",
];
/// Short names Subsonic puts its login under, only ever written `u=`.
const SHORT_KEYS: [&str; 4] = ["u", "p", "t", "s"];
const HEADER_NAMES: [&str; 4] = [
    "authorization",
    "x-emby-token",
    "x-emby-authorization",
    "x-mediabrowser-token",
];
const SCHEMES: [&str; 3] = ["http://", "https://", "file://"];

/// Who is running the app, to be left out of what they share.
#[derive(Clone, Debug, Default)]
pub struct Person {
    pub home: Option<String>,
    pub name: Option<String>,
}

impl Person {
    pub fn current() -> Self {
        let read = |name: &str| std::env::var(name).ok().filter(|value| value.len() > 1);
        Self {
            home: read("HOME"),
            name: read("USER"),
        }
    }

    /// `text` with this person's folder written as `~` and their name gone.
    pub fn anonymise(&self, text: &str) -> String {
        let mut text = text.to_owned();
        if let Some(home) = &self.home {
            text = text.replace(home.trim_end_matches('/'), "~");
        }
        match &self.name {
            Some(name) => replace_word(&text, name),
            None => text,
        }
    }
}

const fn is_word(character: char) -> bool {
    character.is_ascii_alphanumeric() || character == '_' || character == '-'
}

/// Replaces `word` only where it stands on its own.
fn replace_word(text: &str, word: &str) -> String {
    let mut kept = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, after)) = rest.split_once(word) {
        let previous = before
            .chars()
            .next_back()
            .or_else(|| kept.chars().next_back());
        let is_alone = !previous.is_some_and(is_word) && !after.starts_with(is_word);
        kept.push_str(before);
        kept.push_str(if is_alone { REDACTED } else { word });
        rest = after;
    }
    kept.push_str(rest);
    kept
}

/// Everything in `text` that could let someone into a server, or say where it is.
pub fn redact(text: &str) -> String {
    let lines: Vec<String> = text.split('\n').map(redact_line).collect();
    lines.join("\n")
}

fn redact_line(line: &str) -> String {
    let line = redact_addresses(line);
    let line = redact_json_fields(&line);
    let line = redact_header(&line);
    redact_ip_addresses(&redact_parameters(&line))
}

fn starts_with_ignoring_case(text: &str, start: &str) -> bool {
    text.get(..start.len())
        .is_some_and(|head| head.eq_ignore_ascii_case(start))
}

/// Walks `text`; `found` answers with what to write and how much it stands for.
fn rewrite(text: &str, found: impl Fn(&str, Option<char>) -> Option<(String, usize)>) -> String {
    let mut kept = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(first) = rest.chars().next() {
        let previous = kept.chars().next_back();
        let (written, length) =
            found(rest, previous).unwrap_or_else(|| (first.to_string(), first.len_utf8()));
        kept.push_str(&written);
        rest = rest.get(length..).unwrap_or_default();
    }
    kept
}

/// The length of the start of `text` up to the first character that `ends` accepts.
fn until(text: &str, ends: impl Fn(char) -> bool) -> usize {
    text.find(ends).unwrap_or(text.len())
}

fn redact_addresses(line: &str) -> String {
    rewrite(line, |rest, _| {
        SCHEMES
            .iter()
            .any(|scheme| starts_with_ignoring_case(rest, scheme))
            .then(|| {
                let length = until(rest, |c| c.is_whitespace() || "\"'<>)]".contains(c));
                (REDACTED.to_owned(), length)
            })
    })
}

/// The length of a quoted string's inside, stepping over escaped quotes.
fn quoted_length(inside: &str) -> Option<usize> {
    let mut is_escaped = false;
    for (place, character) in inside.char_indices() {
        if character == '"' && !is_escaped {
            return Some(place);
        }
        is_escaped = character == '\\' && !is_escaped;
    }
    None
}

/// `"key": "value"` for a secret key.
fn redact_json_fields(line: &str) -> String {
    rewrite(line, |rest, _| {
        let name = rest.strip_prefix('"')?;
        let key = CREDENTIAL_KEYS.iter().chain(&HEADER_NAMES).find(|key| {
            starts_with_ignoring_case(name, key)
                && name
                    .get(key.len()..)
                    .is_some_and(|after| after.starts_with('"'))
        })?;
        let written_key = name.get(..key.len())?;
        let after_key = name.get(key.len() + 1..)?;
        let value = after_key.trim_start().strip_prefix(':')?.trim_start();
        let inside = value.strip_prefix('"')?;
        let length = rest.len() - inside.len() + quoted_length(inside)? + 1;
        Some((format!("\"{written_key}\":\"{REDACTED}\""), length))
    })
}

/// A header carries its secret to the end of the line.
fn redact_header(line: &str) -> String {
    rewrite(line, |rest, previous| {
        if previous.is_some_and(|c| c.is_ascii_alphanumeric() || c == '_') {
            return None;
        }
        let name = HEADER_NAMES
            .iter()
            .find(|name| starts_with_ignoring_case(rest, name))?;
        let after = rest.get(name.len()..)?;
        let value = after.trim_start().strip_prefix([':', '='])?.trim_start();
        let written = rest.get(..rest.len() - value.len())?;
        Some((format!("{written}{REDACTED}"), rest.len()))
    })
}

/// The length of a parameter's value: quoted, or up to the next separator.
fn value_length(value: &str) -> usize {
    for (open, close) in [("\\\"", "\\\""), ("\"", "\"")] {
        let inside = value.strip_prefix(open);
        if let Some(end) = inside.and_then(|inside| inside.find(close)) {
            return open.len() + end + close.len();
        }
    }
    until(value, |c| c.is_whitespace() || "&\"',;)".contains(c))
}

/// `key=value` for a secret key that does not end a longer word, such as `items=`.
fn redact_parameters(line: &str) -> String {
    rewrite(line, |rest, previous| {
        if previous.is_some_and(is_word) {
            return None;
        }
        let key = CREDENTIAL_KEYS.iter().chain(&SHORT_KEYS).find(|key| {
            starts_with_ignoring_case(rest, key)
                && rest
                    .get(key.len()..)
                    .is_some_and(|after| after.starts_with('='))
        })?;
        let written = rest.get(..=key.len())?;
        let value = rest.get(key.len() + 1..)?;
        let length = written.len() + value_length(value);
        Some((format!("{written}{REDACTED}"), length))
    })
}

fn redact_ip_addresses(line: &str) -> String {
    rewrite(line, |rest, previous| {
        if previous.is_some_and(|c| c.is_ascii_alphanumeric() || c == '.') {
            return None;
        }
        let length = until(rest, |c| !(c.is_ascii_digit() || c == '.'));
        let word = rest.get(..length)?.trim_end_matches('.');
        word.parse::<std::net::Ipv4Addr>()
            .is_ok()
            .then(|| (REDACTED.to_owned(), word.len()))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_a_whole_address_with_its_login() {
        // Given text holding a Subsonic address
        let text = "GET https://music.example.com:4533/rest/ping.view?u=alice&t=abc&s=x failed";

        // When it is redacted
        let redacted = redact(text);

        // Then the address is gone and the rest stays
        assert_eq!(redacted, "GET [redacted] failed");
    }

    #[test]
    fn replaces_the_rest_of_a_header_line() {
        // Given header lines
        let text = "Authorization: MediaBrowser Token=\"secret\"\nX-Emby-Token=abc";

        // When they are redacted
        let redacted = redact(text);

        // Then nothing of the values is left
        assert_eq!(
            redacted,
            "Authorization: [redacted]\nX-Emby-Token=[redacted]"
        );
    }

    #[test]
    fn replaces_secret_json_fields_even_with_escaped_quotes() {
        // Given login bodies
        let text = r#"{"AccessToken":"tok\"en"} {"Username":"jelly","Pw":"secret"}"#;

        // When they are redacted
        let redacted = redact(text);

        // Then only the values change
        assert_eq!(
            redacted,
            r#"{"AccessToken":"[redacted]"} {"Username":"[redacted]","Pw":"[redacted]"}"#
        );
    }

    #[test]
    fn replaces_secret_parameters() {
        // Given bare parameters
        let text = "api_key=k3y&password=hunter2 u=alice&p=enc:6869";

        // When they are redacted
        let redacted = redact(text);

        // Then only the values change
        assert_eq!(
            redacted,
            "api_key=[redacted]&password=[redacted] u=[redacted]&p=[redacted]"
        );
    }

    #[test]
    fn leaves_ordinary_text_alone() {
        // Given text that only looks a little like a secret
        let text = "items=3 at t, version 0.1.0 in src/main.rs:12:5";

        // When it is redacted
        let redacted = redact(text);

        // Then nothing changes
        assert_eq!(redacted, text);
    }

    #[test]
    fn replaces_a_bare_network_address() {
        // Given a failure naming a computer on the network
        let text = "could not reach 192.168.1.20:8096.";

        // When it is redacted
        let redacted = redact(text);

        // Then the address is gone
        assert_eq!(redacted, "could not reach [redacted]:8096.");
    }

    #[test]
    fn writes_the_home_folder_as_a_tilde_and_drops_the_name() {
        // Given a path below the home of someone called ada
        let person = Person {
            home: Some("/Users/ada".to_owned()),
            name: Some("ada".to_owned()),
        };

        // When it is made anonymous
        let text = person.anonymise("/Users/ada/Music owned by ada, not adapter");

        // Then neither the folder nor the name is left
        assert_eq!(text, "~/Music owned by [redacted], not adapter");
    }
}
