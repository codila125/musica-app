//! The LRCLIB search and which of its records are the same song.

use std::io::Read as _;
use std::time::Duration;

use serde_json::Value;

use super::non_empty;
use crate::music::Track;
use crate::platform::fetch::{Fetch, HttpRequest, Timeout, Unreachable, percent_encode};

const SEARCH_ENDPOINT: &str = "https://lrclib.net/api/search";
const CLIENT: &str = concat!("Musica/", env!("CARGO_PKG_VERSION"));
const TIMEOUT: Duration = Duration::from_secs(30);
const DURATION_TOLERANCE_SECONDS: f64 = 2.0;
const NOT_FOUND_STATUS: u16 = 404;
const LARGEST_ANSWER_BYTES: u64 = 4 * 1024 * 1024;

fn is_featuring(word: &str) -> bool {
    let word = word.trim_matches(|character: char| !character.is_alphanumeric());
    ["feat", "ft", "featuring"]
        .iter()
        .any(|known| word.eq_ignore_ascii_case(known))
}

/// The artists named in one credit, lowercase.
fn split_artists(credit: &str) -> Vec<String> {
    credit
        .split([',', ';', '&'])
        .flat_map(|part| {
            let words: Vec<&str> = part.split_whitespace().collect();
            words
                .split(|word| is_featuring(word))
                .map(|name| name.join(" ").to_lowercase())
                .collect::<Vec<_>>()
        })
        .filter(|name| !name.is_empty())
        .collect()
}

fn search_url(track: &Track) -> String {
    let title = percent_encode(track.title.trim().as_bytes());
    let mut url = format!("{SEARCH_ENDPOINT}?track_name={title}");
    // The lead artist alone still finds songs LRCLIB credits to fewer artists.
    let credit = track.artist.as_deref().unwrap_or_default();
    if let Some(lead) = split_artists(credit).first() {
        url.push_str("&artist_name=");
        url.push_str(&percent_encode(lead.as_bytes()));
    }
    url
}

fn text_of<'a>(record: &'a Value, field: &str) -> Option<&'a str> {
    record.get(field)?.as_str()
}

fn is_same_song(record: &Value, track: &Track) -> bool {
    let title = text_of(record, "trackName").map(str::trim);
    if title.map(str::to_lowercase) != Some(track.title.trim().to_lowercase()) {
        return false;
    }
    let artists = split_artists(track.artist.as_deref().unwrap_or_default());
    if !artists.is_empty() {
        let theirs = split_artists(text_of(record, "artistName").unwrap_or_default());
        if !artists.iter().any(|artist| theirs.contains(artist)) {
            return false;
        }
    }
    if track.duration_ms == 0 {
        return true;
    }
    let seconds = Duration::from_millis(track.duration_ms).as_secs_f64();
    record
        .get("duration")
        .and_then(Value::as_f64)
        .is_some_and(|duration| (duration - seconds).abs() <= DURATION_TOLERANCE_SECONDS)
}

/// Lyrics that can follow the song, from any match, before the first plain ones.
fn pick(records: &[Value], track: &Track) -> Option<String> {
    let matching: Vec<&Value> = records
        .iter()
        .filter(|record| is_same_song(record, track))
        .collect();
    ["syncedLyrics", "plainLyrics"].iter().find_map(|field| {
        matching
            .iter()
            .find_map(|record| text_of(record, field).and_then(non_empty))
    })
}

/// `Ok(None)` when LRCLIB has nothing for the song.
pub fn search(fetch: &dyn Fetch, track: &Track) -> Result<Option<String>, Unreachable> {
    let response = fetch.get(HttpRequest {
        url: &search_url(track),
        headers: &[("Lrclib-Client", CLIENT), ("User-Agent", CLIENT)],
        timeout: Timeout::Whole(TIMEOUT),
    })?;
    if response.status == NOT_FOUND_STATUS {
        return Ok(None);
    }
    if response.status != 200 {
        log::warn!("LRCLIB answered with status {}", response.status);
        return Err(Unreachable);
    }
    let records: Vec<Value> = serde_json::from_reader(response.body.take(LARGEST_ANSWER_BYTES))
        .map_err(|error| {
            log::warn!("LRCLIB sent an answer that cannot be read: {error}");
            Unreachable
        })?;
    Ok(pick(&records, track))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::fetch::testing::{Answer, FakeFetch};

    fn make_track(title: &str, artist: Option<&str>) -> Track {
        Track {
            title: title.to_owned(),
            artist: artist.map(ToOwned::to_owned),
            duration_ms: 181_000,
            ..Track::default()
        }
    }

    fn found(body: &str, track: &Track) -> Option<String> {
        search(&FakeFetch::new([Answer::json(body)]), track).expect("answered")
    }

    #[test]
    fn searches_by_title_and_lead_artist_under_its_own_name() {
        // Given a track with two artists
        let fetch = FakeFetch::new([Answer::json("[]")]);

        // When LRCLIB is searched
        search(&fetch, &make_track("Track One", Some("Artist One, Guest"))).expect("answered");

        // Then one search names the lead artist and the app
        assert_eq!(
            fetch.urls(),
            [format!(
                "{SEARCH_ENDPOINT}?track_name=Track%20One&artist_name=artist%20one"
            )]
        );
        let headers = fetch.headers();
        assert!(headers.contains(&("Lrclib-Client".to_owned(), CLIENT.to_owned())));
        assert!(headers.contains(&("User-Agent".to_owned(), CLIENT.to_owned())));
    }

    #[test]
    fn accepts_a_record_sharing_one_artist() {
        // Given a track with an artist LRCLIB does not list
        let track = make_track("Song", Some("Atif Aslam feat. Extra"));
        let body = r#"[{"trackName":"song","artistName":"Atif Aslam, Tulsi Kumar","duration":182,"plainLyrics":"Words"}]"#;

        // When the records are matched
        let lyrics = found(body, &track);

        // Then one shared artist is enough
        assert_eq!(lyrics.as_deref(), Some("Words"));
    }

    #[test]
    fn rejects_other_artists_titles_and_lengths() {
        // Given records that each differ in one way
        let body = r#"[
            {"trackName":"Song","artistName":"Other","duration":181,"plainLyrics":"a"},
            {"trackName":"Song 2","artistName":"Ana","duration":181,"plainLyrics":"b"},
            {"trackName":"Song","artistName":"Ana","duration":184,"plainLyrics":"c"}
        ]"#;

        // When the records are matched
        let lyrics = found(body, &make_track("Song", Some("Ana")));

        // Then none is taken
        assert_eq!(lyrics, None);
    }

    #[test]
    fn prefers_lyrics_that_carry_timings() {
        // Given two matches where only the second is synced
        let body = r#"[
            {"trackName":"Song","duration":181,"plainLyrics":"First","syncedLyrics":null},
            {"trackName":"Song","duration":181,"plainLyrics":"First","syncedLyrics":"[00:01.00] First"}
        ]"#;

        // When the records are matched for a track without an artist
        let lyrics = found(body, &make_track("Song", None));

        // Then the timed words win
        assert_eq!(lyrics.as_deref(), Some("[00:01.00] First"));
    }
}
