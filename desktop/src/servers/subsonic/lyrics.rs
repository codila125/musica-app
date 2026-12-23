//! `OpenSubsonic`'s timed lyrics, with the plain-text endpoint every Subsonic server has.

use std::time::{Duration, Instant};

use serde_json::Value;

use super::read_response;
use crate::music::SourceError;
use crate::platform::network::{Method, Request};
use crate::servers::lyrics::{ServerLine, join_lines};
use crate::servers::request::{self, Failure, filled, text};

const BY_ID_PATH: &str = "/rest/getLyricsBySongId.view?";
const BY_TITLE_PATH: &str = "/rest/getLyrics.view?";
const NOT_FOUND_CODE: i64 = 70;

fn ask(url: &str, timeout: Duration) -> Result<Value, Failure> {
    read_response(request::exchange_json(Request {
        method: Method::Get,
        url,
        headers: &[],
        body: &[],
        timeout,
        max_bytes: 0,
    })?)
}

/// `budget` covers both endpoints, so a stalled server is waited for once.
pub fn fetch(url: &str, budget: Duration) -> Result<Option<String>, SourceError> {
    let started = Instant::now();
    let answer = ask(url, budget);
    let has_timed = matches!(&answer, Ok(body) if body.get("lyricsList").is_some());
    let is_final = matches!(&answer, Err(Failure::NoAnswer | Failure::Status(401 | 403)));
    if has_timed || is_final || !url.contains(BY_ID_PATH) {
        return read(answer);
    }
    // An older server without timed lyrics.
    let left = budget.saturating_sub(started.elapsed());
    if left.is_zero() {
        return Ok(None);
    }
    read(ask(&url.replace(BY_ID_PATH, BY_TITLE_PATH), left))
}

fn read(answer: Result<Value, Failure>) -> Result<Option<String>, SourceError> {
    match answer {
        Ok(body) => Ok(structured(&body).or_else(|| filled(body.get("lyrics")?, "value"))),
        Err(
            Failure::Status(404)
            | Failure::Refused {
                code: Some(NOT_FOUND_CODE),
                ..
            },
        ) => Ok(None),
        Err(failure) => Err(failure.into()),
    }
}

/// Takes the first synced version when a song has several.
fn structured(body: &Value) -> Option<String> {
    let versions = body
        .get("lyricsList")?
        .get("structuredLyrics")?
        .as_array()?;
    let synced = |version: &&Value| version.get("synced") == Some(&Value::Bool(true));
    let version = versions
        .iter()
        .find(synced)
        .or_else(|| versions.iter().find(|version| version.is_object()))?;
    // A positive offset means the lyrics appear sooner.
    let offset = version.get("offset").and_then(Value::as_f64).unwrap_or(0.0);
    let lines: Vec<_> = version
        .get("line")?
        .as_array()?
        .iter()
        .map(|line| {
            let start = line.get("start").and_then(Value::as_f64);
            ServerLine {
                start_ms: start.map(|start| (start - offset).max(0.0)),
                text: text(line, "value").unwrap_or_default(),
            }
        })
        .collect();
    join_lines(&lines)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::platform::network::test_server::{Canned, TestServer};

    fn ok(mut body: Value) -> Canned {
        body["status"] = json!("ok");
        Canned::new(200, json!({ "subsonic-response": body }).to_string())
    }

    fn fetch_from(server: &TestServer) -> Result<Option<String>, SourceError> {
        let url = format!("{}{BY_ID_PATH}u=me&id=s1&title=One", server.url());
        fetch(&url, Duration::from_secs(5))
    }

    fn parsed(versions: &Value) -> Option<String> {
        structured(&json!({ "lyricsList": { "structuredLyrics": versions } }))
    }

    #[test]
    fn keeps_timings_and_prefers_synced_lyrics() {
        // Given plain and synced versions
        let versions = json!([
            { "synced": false, "line": [{ "value": "Plain line" }] },
            { "synced": true, "line": [
                { "start": 0, "value": "First line" },
                { "start": 62_500, "value": "Second line" },
            ]},
        ]);

        // When they are read
        let lyrics = parsed(&versions);

        // Then the synced one is used
        assert_eq!(
            lyrics.as_deref(),
            Some("[00:00.000] First line\n[01:02.500] Second line")
        );
    }

    #[test]
    fn shifts_timings_by_the_offset_but_not_before_the_start() {
        // Given lyrics that should appear 300 milliseconds sooner
        let versions = json!([{ "synced": true, "offset": 300, "line": [
            { "start": 100, "value": "First line" },
            { "start": 2000, "value": "Second line" },
        ]}]);

        // When they are read
        let lyrics = parsed(&versions);

        // Then lines move earlier
        assert_eq!(
            lyrics.as_deref(),
            Some("[00:00.000] First line\n[00:01.700] Second line")
        );
    }

    #[test]
    fn reads_unsynced_lyrics_as_plain_text() {
        // Given lyrics without timings
        let versions = json!([{ "synced": false, "line": [
            { "value": "First line" }, { "value": "Second line" },
        ]}]);

        // When they are read
        let lyrics = parsed(&versions);

        // Then the lines are plain
        assert_eq!(lyrics.as_deref(), Some("First line\nSecond line"));
    }

    #[test]
    fn asks_the_older_endpoint_when_the_new_one_is_unknown() {
        // Given a server that only offers lyrics by title
        let server = TestServer::answering(|request| match request.path() {
            "/rest/getLyrics.view" => ok(json!({ "lyrics": { "value": "Plain line" } })),
            _ => Canned::new(404, ""),
        });

        // When lyrics are fetched
        let lyrics = fetch_from(&server);

        // Then the plain ones are found with the same question
        assert_eq!(lyrics, Ok(Some("Plain line".to_owned())));
        let requests = server.requests();
        assert_eq!(requests.len(), 2);
        assert_eq!(requests[1].query("title").as_deref(), Some("One"));
    }

    #[test]
    fn does_not_ask_twice_when_the_song_has_no_lyrics() {
        // Given a server that knows timed lyrics but has none
        let server = TestServer::answering(|_| ok(json!({ "lyricsList": {} })));

        // When lyrics are fetched
        let lyrics = fetch_from(&server);

        // Then its answer is final
        assert_eq!(lyrics, Ok(None));
        assert_eq!(server.requests().len(), 1);
    }

    #[test]
    fn gives_a_stalled_server_one_waiting_time() {
        // Given a server slower than the budget
        let server = TestServer::answering(|_| {
            ok(json!({ "lyricsList": {} })).after(Duration::from_millis(500))
        });
        let url = format!("{}{BY_ID_PATH}id=s1", server.url());

        // When lyrics are fetched
        let lyrics = fetch(&url, Duration::from_millis(100));

        // Then the older endpoint is not waited for as well
        assert_eq!(lyrics, Err(SourceError::Unreachable));
        assert_eq!(server.requests().len(), 1);
    }

    #[test]
    fn has_none_when_neither_endpoint_finds_the_song() {
        // Given a server that does not know the song
        let server = TestServer::answering(|_| {
            ok_failed(&json!({ "code": 70, "message": "Song not found" }))
        });

        // When lyrics are fetched
        let lyrics = fetch_from(&server);

        // Then that is not a failure
        assert_eq!(lyrics, Ok(None));
    }

    fn ok_failed(error: &Value) -> Canned {
        let body = json!({ "subsonic-response": { "status": "failed", "error": error } });
        Canned::new(200, body.to_string())
    }
}
