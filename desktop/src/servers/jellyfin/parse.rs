//! Jellyfin's items as our own types.

use serde_json::Value;

use super::{JellyfinConnection, TICKS_PER_MS};
use crate::music::{AlbumSummary, ArtistSummary, PlaylistSummary, SourceError, Track};
use crate::servers::request::{address, filled, text};

/// Cover thumb size: a 44 point row box on a retina screen.
const COVER_ART_SIZE: &str = "88";

/// The objects in an item listing's `Items` array.
pub fn records(payload: Value) -> Result<Vec<Value>, SourceError> {
    let Value::Object(mut listing) = payload else {
        return Err(SourceError::UnexpectedResponse);
    };
    let Some(Value::Array(mut items)) = listing.remove("Items") else {
        return Err(SourceError::UnexpectedResponse);
    };
    items.retain(Value::is_object);
    Ok(items)
}

fn url(connection: &JellyfinConnection, path: &[&str], query: &[(&str, &str)]) -> Option<String> {
    address(&connection.server_url, path, query).ok()
}

/// The audio player cannot send headers, so the addresses carry the token.
fn audio_url(connection: &JellyfinConnection, id: &str, what: &str) -> Option<String> {
    let mut query = vec![
        ("ApiKey", connection.token.as_str()),
        ("deviceId", &connection.device_id),
    ];
    if what == "stream" {
        query.insert(0, ("static", "true"));
    }
    url(connection, &["Audio", id, what], &query)
}

/// The item's own picture, or its album's: Jellyfin does not repeat an album's cover on its songs.
fn artwork_url(item: &Value, connection: &JellyfinConnection) -> Option<String> {
    let has_own = (item.get("ImageTags")).is_some_and(|tags| tags.get("Primary").is_some());
    let id = if has_own {
        text(item, "Id")?
    } else {
        text(item, "AlbumPrimaryImageTag")?;
        text(item, "AlbumId")?
    };
    let query = [
        ("fillHeight", COVER_ART_SIZE),
        ("fillWidth", COVER_ART_SIZE),
        ("ApiKey", &connection.token),
    ];
    url(connection, &["Items", id, "Images", "Primary"], &query)
}

fn artist_names(item: &Value) -> Option<String> {
    let names: Vec<&str> = item
        .get("Artists")?
        .as_array()?
        .iter()
        .filter_map(|artist| artist.as_str().map(str::trim))
        .filter(|artist| !artist.is_empty())
        .collect();
    (!names.is_empty()).then(|| names.join(", "))
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a duration in milliseconds is small, and negatives saturate to zero"
)]
fn duration_ms(item: &Value) -> u64 {
    let ticks = item.get("RunTimeTicks").and_then(Value::as_f64);
    ticks.map_or(0, |ticks| (ticks / TICKS_PER_MS).round() as u64)
}

#[expect(clippy::cast_possible_truncation, reason = "a gain is a few decibels")]
fn gain_db(item: &Value) -> Option<f32> {
    let gain = item.get("NormalizationGain")?.as_f64()?;
    Some(gain as f32)
}

pub fn track(item: &Value, connection: &JellyfinConnection) -> Option<Track> {
    let (id, name) = (text(item, "Id")?, text(item, "Name")?);
    let container = text(item, "Container").and_then(|list| list.split(',').next());
    // Servers that predate HasLyrics omit it, so only an explicit false skips the request.
    let has_lyrics = item.get("HasLyrics").and_then(Value::as_bool) != Some(false);
    Some(Track {
        id: id.to_owned(),
        uri: audio_url(connection, id, "stream")?,
        title: name.to_owned(),
        artist: artist_names(item),
        album: filled(item, "Album"),
        duration_ms: duration_ms(item),
        artwork_url: artwork_url(item, connection),
        lyrics_uri: has_lyrics
            .then(|| audio_url(connection, id, "Lyrics"))
            .flatten(),
        format: container.filter(|c| !c.is_empty()).map(str::to_uppercase),
        added_at: filled(item, "DateCreated"),
        gain_db: gain_db(item),
        playlist_entry_id: text(item, "PlaylistItemId").map(str::to_owned),
        ..Track::default()
    })
}

fn artist(item: &Value, connection: &JellyfinConnection) -> Option<ArtistSummary> {
    Some(ArtistSummary {
        id: text(item, "Id")?.to_owned(),
        name: text(item, "Name")?.to_owned(),
        artwork_url: artwork_url(item, connection),
    })
}

pub fn artists(records: &[Value], connection: &JellyfinConnection) -> Vec<ArtistSummary> {
    records
        .iter()
        .filter_map(|item| artist(item, connection))
        .collect()
}

pub fn albums(records: &[Value], connection: &JellyfinConnection) -> Vec<AlbumSummary> {
    let album = |item: &Value| {
        let base = artist(item, connection)?;
        let year = item.get("ProductionYear").and_then(Value::as_u64);
        Some(AlbumSummary {
            id: base.id,
            name: base.name,
            artwork_url: base.artwork_url,
            artist: filled(item, "AlbumArtist"),
            year: year.and_then(|year| u32::try_from(year).ok()),
        })
    };
    records.iter().filter_map(album).collect()
}

/// The albums the items belong to, each once, in first-seen order.
pub fn album_ids(records: &[Value]) -> Vec<&str> {
    let mut ids: Vec<&str> = Vec::new();
    for id in records.iter().filter_map(|item| text(item, "AlbumId")) {
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    ids
}

pub fn playlist(item: &Value) -> Option<PlaylistSummary> {
    let count = item.get("ChildCount").and_then(Value::as_u64);
    Some(PlaylistSummary {
        id: text(item, "Id")?.to_owned(),
        name: text(item, "Name")?.to_owned(),
        track_count: count
            .and_then(|count| usize::try_from(count).ok())
            .unwrap_or(0),
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn connection() -> JellyfinConnection {
        JellyfinConnection {
            server_url: "https://jf.example.com".to_owned(),
            user_id: "user-1".to_owned(),
            token: "tok-1".to_owned(),
            device_id: "dev-1".to_owned(),
        }
    }

    #[test]
    fn reads_a_track_with_token_carrying_addresses() {
        // Given one audio item
        let item = json!({
            "Id": "a1", "Name": "Song One", "Artists": ["Artist One", " ", "Artist Two"],
            "Album": "Blue", "RunTimeTicks": 2_400_000_000_u64, "Container": "flac,mp4",
            "ImageTags": { "Primary": "tag" }, "NormalizationGain": -7.5,
            "PlaylistItemId": "entry-1",
        });

        // When it is read
        let track = track(&item, &connection()).unwrap();

        // Then everything the server sent is kept
        assert_eq!(
            track,
            Track {
                id: "a1".to_owned(),
                title: "Song One".to_owned(),
                artist: Some("Artist One, Artist Two".to_owned()),
                album: Some("Blue".to_owned()),
                duration_ms: 240_000,
                format: Some("FLAC".to_owned()),
                gain_db: Some(-7.5),
                playlist_entry_id: Some("entry-1".to_owned()),
                uri: "https://jf.example.com/Audio/a1/stream?static=true&ApiKey=tok-1&deviceId=dev-1"
                    .to_owned(),
                lyrics_uri: Some(
                    "https://jf.example.com/Audio/a1/Lyrics?ApiKey=tok-1&deviceId=dev-1".to_owned()
                ),
                artwork_url: Some(
                    "https://jf.example.com/Items/a1/Images/Primary?fillHeight=88&fillWidth=88&ApiKey=tok-1"
                        .to_owned()
                ),
                ..Track::default()
            }
        );
    }

    #[test]
    fn shows_the_cover_of_the_album_for_a_song_without_its_own() {
        // Given a song whose picture lies beside it in the album's folder
        let item = json!({
            "Id": "a1", "Name": "Song", "ImageTags": {},
            "AlbumId": "al1", "AlbumPrimaryImageTag": "tag",
        });

        // When it is read
        let track = track(&item, &connection()).unwrap();

        // Then its cover is the album's
        let cover = track.artwork_url.unwrap();
        assert!(cover.starts_with("https://jf.example.com/Items/al1/Images/Primary?"));
    }

    #[test]
    fn leaves_out_what_the_item_does_not_have() {
        // Given a bare item that says it has no lyrics
        let item =
            json!({ "Id": "a1", "Name": "Song", "HasLyrics": false, "NormalizationGain": null });

        // When it is read
        let track = track(&item, &connection()).unwrap();

        // Then there is no cover, lyrics address or gain
        assert_eq!(
            (track.artwork_url, track.lyrics_uri, track.gain_db),
            (None, None, None)
        );
    }

    #[test]
    fn maps_albums_and_artists_and_skips_nameless_ones() {
        // Given listed items, one without an id
        let records = [
            json!({ "Id": "al", "Name": "Blue", "AlbumArtist": " Joni ", "ProductionYear": 1971 }),
            json!({ "Name": "No id" }),
        ];

        // When they are read
        let albums = albums(&records, &connection());

        // Then only the whole one remains
        assert_eq!(
            albums,
            [AlbumSummary {
                id: "al".to_owned(),
                name: "Blue".to_owned(),
                artist: Some("Joni".to_owned()),
                year: Some(1971),
                artwork_url: None,
            }]
        );
        assert_eq!(artists(&records, &connection()).len(), 1);
    }

    #[test]
    fn lists_each_album_of_the_tracks_once() {
        // Given tracks from two albums and a loose one
        let records = [
            json!({ "AlbumId": "album-1" }),
            json!({ "AlbumId": "album-2" }),
            json!({}),
            json!({ "AlbumId": "album-1" }),
        ];

        // When their albums are collected
        let ids = album_ids(&records);

        // Then each appears once, in order
        assert_eq!(ids, ["album-1", "album-2"]);
    }

    #[test]
    fn rejects_a_payload_without_an_item_list() {
        // Given other shapes
        let payloads = [json!(null), json!({}), json!({ "Items": 3 })];

        // When they are read
        let answers = payloads.map(records);

        // Then all are unexpected
        assert_eq!(answers, [const { Err(SourceError::UnexpectedResponse) }; 3]);
    }
}
