//! Searching, ordering and grouping the indexed songs.

use std::cmp::{Ordering, Reverse};
use std::collections::BTreeMap;
use std::path::Path;

use super::index::Song;
use crate::music::{AlbumSummary, ArtistSummary, SortDirection, SortSelection, Track, TrackSort};
use crate::platform::paths::{digest, file_uri};

/// Shorter files are notification sounds and ringtones, not music.
const SHORTEST_SONG_MS: u64 = 20_000;
const VARIOUS_ARTISTS: &str = "Various Artists";

pub const fn is_music(song: &Song) -> bool {
    song.duration_ms >= SHORTEST_SONG_MS
}

pub fn to_track(song: &Song, covers: &Path) -> Track {
    Track {
        id: song.id.clone(),
        uri: file_uri(&song.path),
        title: song.title.clone(),
        artist: song.artist.clone(),
        album: song.album.clone(),
        duration_ms: song.duration_ms,
        artwork_url: cover_uri(song, covers),
        format: song
            .path
            .extension()
            .map(|extension| extension.to_string_lossy().to_uppercase()),
        added_at: Some(format!("{:020}", song.modified)),
        gain_db: song.gain_db,
        ..Track::default()
    }
}

fn cover_uri(song: &Song, covers: &Path) -> Option<String> {
    song.cover.as_ref().map(|name| file_uri(&covers.join(name)))
}

/// Whether `query`, already lowercase, is in any of `texts`.
fn contains(texts: &[Option<&str>], query: &str) -> bool {
    query.is_empty()
        || texts
            .iter()
            .flatten()
            .any(|text| text.to_lowercase().contains(query))
}

pub fn matches(song: &Song, query: &str) -> bool {
    let file_name = song.path.file_name().and_then(|name| name.to_str());
    contains(
        &[
            Some(&song.title),
            song.artist.as_deref(),
            song.album.as_deref(),
            file_name,
        ],
        query,
    )
}

const fn directed(order: Ordering, direction: SortDirection) -> Ordering {
    match direction {
        SortDirection::Ascending => order,
        SortDirection::Descending => order.reverse(),
    }
}

pub fn sort_songs(songs: &mut [&Song], selection: SortSelection) {
    let descending = selection.direction == SortDirection::Descending;
    match (selection.sort, descending) {
        (TrackSort::Date, false) => songs.sort_by_key(|song| song.modified),
        (TrackSort::Date, true) => songs.sort_by_key(|song| Reverse(song.modified)),
        (TrackSort::Length, false) => songs.sort_by_key(|song| song.duration_ms),
        (TrackSort::Length, true) => songs.sort_by_key(|song| Reverse(song.duration_ms)),
        (TrackSort::Alphabetical, false) => {
            songs.sort_by_cached_key(|song| song.title.to_lowercase());
        }
        (TrackSort::Alphabetical, true) => {
            songs.sort_by_cached_key(|song| Reverse(song.title.to_lowercase()));
        }
    }
}

/// The order of one album: disc, then track number, then title.
pub fn sort_as_album(songs: &mut [&Song]) {
    songs.sort_by_cached_key(|song| {
        (
            song.disc_number.unwrap_or(1),
            song.track_number.unwrap_or(u32::MAX),
            song.title.to_lowercase(),
        )
    });
}

/// An album's songs agree on its name and either its album artist or their folder.
pub fn album_id(song: &Song) -> Option<String> {
    let name = song.album.as_ref()?.to_lowercase();
    let owner = song.album_artist.as_ref().map_or_else(
        || {
            song.path
                .parent()
                .map_or_else(String::new, |folder| folder.to_string_lossy().into_owned())
        },
        |artist| artist.to_lowercase(),
    );
    Some(digest(format!("album\0{name}\0{owner}").as_bytes()))
}

pub fn artist_id(name: &str) -> String {
    digest(format!("artist\0{}", name.to_lowercase()).as_bytes())
}

/// A listed album or artist, with what it can be ordered by.
struct Group<T> {
    summary: T,
    name: String,
    newest: u64,
    duration_ms: u64,
}

fn ordered<T>(groups: BTreeMap<String, Group<T>>, selection: SortSelection) -> Vec<T> {
    let mut groups: Vec<Group<T>> = groups.into_values().collect();
    groups.sort_by(|left, right| {
        let order = match selection.sort {
            TrackSort::Date => left.newest.cmp(&right.newest),
            TrackSort::Length => left.duration_ms.cmp(&right.duration_ms),
            TrackSort::Alphabetical => left.name.cmp(&right.name),
        };
        directed(order, selection.direction)
    });
    groups.into_iter().map(|group| group.summary).collect()
}

fn add<T>(group: &mut Group<T>, song: &Song) {
    group.newest = group.newest.max(song.modified);
    group.duration_ms += song.duration_ms;
}

fn new_album(id: &str, song: &Song) -> Group<AlbumSummary> {
    let name = song.album.clone().unwrap_or_default();
    Group {
        name: name.to_lowercase(),
        summary: AlbumSummary {
            id: id.to_owned(),
            name,
            artist: song.album_artist.clone().or_else(|| song.artist.clone()),
            year: None,
            artwork_url: None,
        },
        newest: 0,
        duration_ms: 0,
    }
}

/// The albums of `songs` whose name or artist holds `query`.
pub fn albums(
    songs: &[&Song],
    covers: &Path,
    (query, selection): (&str, SortSelection),
) -> Vec<AlbumSummary> {
    let mut groups = BTreeMap::new();
    for song in songs {
        let Some(id) = album_id(song) else { continue };
        let group = groups
            .entry(id.clone())
            .or_insert_with(|| new_album(&id, song));
        add(group, song);
        let album = &mut group.summary;
        album.year = album.year.or(song.year);
        album.artwork_url = album.artwork_url.take().or_else(|| cover_uri(song, covers));
        if song.album_artist.is_none() && album.artist != song.artist {
            album.artist = Some(VARIOUS_ARTISTS.to_owned());
        }
    }
    groups.retain(|_, group| {
        let album = &group.summary;
        contains(&[Some(&album.name), album.artist.as_deref()], query)
    });
    ordered(groups, selection)
}

pub fn artists(
    songs: &[&Song],
    covers: &Path,
    (query, selection): (&str, SortSelection),
) -> Vec<ArtistSummary> {
    let mut groups = BTreeMap::new();
    for song in songs {
        let Some(name) = &song.artist else { continue };
        if !contains(&[Some(name)], query) {
            continue;
        }
        let id = artist_id(name);
        let group = groups.entry(id.clone()).or_insert_with(|| Group {
            summary: ArtistSummary {
                id,
                name: name.clone(),
                artwork_url: None,
            },
            name: name.to_lowercase(),
            newest: 0,
            duration_ms: 0,
        });
        add(group, song);
        let artist = &mut group.summary;
        artist.artwork_url = artist
            .artwork_url
            .take()
            .or_else(|| cover_uri(song, covers));
    }
    ordered(groups, selection)
}
