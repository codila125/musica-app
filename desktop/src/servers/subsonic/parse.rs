//! Subsonic's records as our own types.

use serde_json::Value;

use super::Subsonic;
use crate::music::{AlbumSummary, ArtistSummary, PlaylistSummary, SourceError, Track};
use crate::servers::request::{filled, text};

/// Cover thumb size: a 44 point row box on a retina screen.
const COVER_ART_SIZE: &str = "88";

/// Subsonic sends a list, a lone object, or nothing at all.
pub fn records(value: Option<&Value>) -> Result<Vec<&Value>, SourceError> {
    match value {
        None => Ok(Vec::new()),
        Some(Value::Array(entries)) => Ok(entries.iter().filter(|e| e.is_object()).collect()),
        Some(entry @ Value::Object(_)) => Ok(vec![entry]),
        Some(_) => Err(SourceError::UnexpectedResponse),
    }
}

fn cover_art_url(record: &Value, source: &Subsonic) -> Option<String> {
    let query = [("id", text(record, "coverArt")?), ("size", COVER_ART_SIZE)];
    source.url("getCoverArt", &query).ok()
}

/// Asks by song ID; the title and artist are for servers that only know the older endpoint.
fn lyrics_url(source: &Subsonic, track: &Track) -> Option<String> {
    let mut query = vec![("id", track.id.as_str()), ("title", &track.title)];
    if let Some(artist) = &track.artist {
        query.push(("artist", artist));
    }
    source.url("getLyricsBySongId", &query).ok()
}

/// `OpenSubsonic` replay gain: the track gain, or the server's fallback when it has none.
#[expect(clippy::cast_possible_truncation, reason = "a gain is a few decibels")]
fn replay_gain_db(song: &Value) -> Option<f32> {
    let gains = song.get("replayGain")?;
    let gain = ["trackGain", "fallbackGain"]
        .iter()
        .find_map(|name| gains.get(name).and_then(Value::as_f64))?;
    Some(gain as f32)
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a duration in milliseconds is small, and negatives saturate to zero"
)]
fn duration_ms(song: &Value) -> u64 {
    let seconds = song.get("duration").and_then(Value::as_f64);
    seconds.map_or(0, |seconds| (seconds * 1000.0).round() as u64)
}

pub fn track(song: &Value, source: &Subsonic) -> Option<Track> {
    let (id, title) = (text(song, "id")?, text(song, "title")?);
    let mut track = Track {
        id: id.to_owned(),
        title: title.to_owned(),
        uri: source.url("stream", &[("id", id)]).ok()?,
        artist: filled(song, "artist"),
        album: filled(song, "album"),
        duration_ms: duration_ms(song),
        artwork_url: cover_art_url(song, source),
        format: filled(song, "suffix").map(|suffix| suffix.to_uppercase()),
        added_at: filled(song, "created"),
        gain_db: replay_gain_db(song),
        ..Track::default()
    };
    track.lyrics_uri = lyrics_url(source, &track);
    Some(track)
}

/// A playlist's songs, each knowing its position, which is how it is removed.
pub fn playlist_entries(
    entries: Option<&Value>,
    source: &Subsonic,
) -> Result<Vec<Track>, SourceError> {
    let at = |(index, song): (usize, &Value)| {
        track(song, source).map(|track| Track {
            playlist_entry_id: Some(index.to_string()),
            ..track
        })
    };
    Ok(records(entries)?
        .into_iter()
        .enumerate()
        .filter_map(at)
        .collect())
}

fn artist(record: &Value, source: &Subsonic) -> Option<ArtistSummary> {
    Some(ArtistSummary {
        id: text(record, "id")?.to_owned(),
        name: text(record, "name")?.to_owned(),
        artwork_url: cover_art_url(record, source),
    })
}

pub fn artists(
    value: Option<&Value>,
    source: &Subsonic,
) -> Result<Vec<ArtistSummary>, SourceError> {
    let records = records(value)?;
    Ok(records
        .into_iter()
        .filter_map(|record| artist(record, source))
        .collect())
}

pub fn albums(value: Option<&Value>, source: &Subsonic) -> Result<Vec<AlbumSummary>, SourceError> {
    let album = |record: &Value| {
        let base = artist(record, source)?;
        let year = record.get("year").and_then(Value::as_u64);
        Some(AlbumSummary {
            id: base.id,
            name: base.name,
            artwork_url: base.artwork_url,
            artist: filled(record, "artist"),
            year: year.and_then(|year| u32::try_from(year).ok()),
        })
    };
    Ok(records(value)?.into_iter().filter_map(album).collect())
}

pub fn playlists(value: Option<&Value>) -> Result<Vec<PlaylistSummary>, SourceError> {
    let playlist = |record: &Value| {
        let count = record.get("songCount").and_then(Value::as_u64);
        Some(PlaylistSummary {
            id: text(record, "id")?.to_owned(),
            name: text(record, "name")?.to_owned(),
            track_count: count
                .and_then(|count| usize::try_from(count).ok())
                .unwrap_or(0),
        })
    };
    Ok(records(value)?.into_iter().filter_map(playlist).collect())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::servers::subsonic::SubsonicConnection;

    fn source() -> Subsonic {
        Subsonic::new(SubsonicConnection {
            server_url: "https://sonic.example.com".to_owned(),
            username: "alice".to_owned(),
            salt: "abc".to_owned(),
            token: "tok".to_owned(),
        })
    }

    const AUTH: &str = "u=alice&t=tok&s=abc&v=1.16.1&c=Musica&f=json";

    #[test]
    fn reads_a_song_with_login_carrying_addresses() {
        // Given one song
        let song = json!({
            "id": "s 1", "title": "Song", "artist": " Ana ", "album": "Blue", "duration": 120,
            "coverArt": "c1", "suffix": "flac", "replayGain": { "trackGain": -6.5 },
        });

        // When it is read
        let track = track(&song, &source()).unwrap();

        // Then everything the server sent is kept
        let base = "https://sonic.example.com/rest";
        assert_eq!(
            track,
            Track {
                id: "s 1".to_owned(),
                title: "Song".to_owned(),
                artist: Some("Ana".to_owned()),
                album: Some("Blue".to_owned()),
                duration_ms: 120_000,
                format: Some("FLAC".to_owned()),
                gain_db: Some(-6.5),
                uri: format!("{base}/stream.view?{AUTH}&id=s+1"),
                artwork_url: Some(format!("{base}/getCoverArt.view?{AUTH}&id=c1&size=88")),
                lyrics_uri: Some(format!(
                    "{base}/getLyricsBySongId.view?{AUTH}&id=s+1&title=Song&artist=Ana"
                )),
                ..Track::default()
            }
        );
    }

    #[test]
    fn uses_the_fallback_gain_when_the_track_has_none() {
        // Given songs with some or no gain
        let songs = [
            json!({ "replayGain": { "fallbackGain": -3.0 } }),
            json!({ "replayGain": {} }),
            json!({}),
        ];

        // When their gain is read
        let gains = songs.map(|song| replay_gain_db(&song));

        // Then the fallback counts and nothing is invented
        assert_eq!(gains, [Some(-3.0), None, None]);
    }

    #[test]
    fn reads_a_list_a_lone_object_or_nothing() {
        // Given the shapes servers send
        let many = json!([{ "id": "a", "name": "A" }, 3, { "id": "b" }]);
        let lone = json!({ "id": "c", "name": "C" });

        // When albums are read
        let counts =
            [Some(&many), Some(&lone), None].map(|value| albums(value, &source()).unwrap().len());

        // Then nameless and stray entries are skipped
        assert_eq!(counts, [1, 1, 0]);
        assert_eq!(
            records(Some(&json!(null))),
            Err(SourceError::UnexpectedResponse)
        );
    }

    #[test]
    fn numbers_playlist_entries_by_their_place() {
        // Given a playlist with an unreadable entry in the middle
        let entries = json!([{ "id": "a", "title": "A" }, {}, { "id": "c", "title": "C" }]);

        // When it is read
        let tracks = playlist_entries(Some(&entries), &source()).unwrap();

        // Then each keeps the server's position
        let places: Vec<_> = tracks
            .into_iter()
            .filter_map(|t| t.playlist_entry_id)
            .collect();
        assert_eq!(places, ["0", "2"]);
    }
}
