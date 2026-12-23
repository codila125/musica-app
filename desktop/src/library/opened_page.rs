//! One open album, artist, playlist or favorites page: what it loads and what it lists.

use super::lines::{Line, Section, artist_lines, song_lines};
use super::song_order::{counted, found, song_count, sorted};
use crate::music::{
    AlbumSummary, MusicSource, SortSelection, SourceError, SourceKind, Track, TrackPage,
};
use crate::player::QueueOrigin;
use crate::shell::route::{Route, Target};

/// How many namesakes are looked through for more about an album or artist.
const NAMESAKES: usize = 50;

/// Everything a page loads.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Music {
    pub tracks: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
    /// The album's cover or the artist's portrait.
    pub picture: Option<String>,
    pub artist: Option<String>,
    pub year: Option<u32>,
}

#[derive(Debug)]
pub enum Contents {
    Loading,
    Failed,
    Ready(Music),
}

#[derive(Debug)]
pub struct OpenedPage {
    pub route: Route,
    pub origin: QueueOrigin,
    /// The key of its list.
    pub key: String,
    pub contents: Contents,
    /// Its songs, searched and in order.
    pub shown: Vec<Track>,
    pub lines: Vec<Line>,
    /// Counts new lines, so the list only measures them again when there are any.
    pub version: u32,
    pub expanded: Vec<Section>,
}

/// How the songs of playlists and favorites are looked at.
#[derive(Clone, Debug, Default)]
pub struct Arrangement {
    pub query: String,
    pub sort: SortSelection,
}

pub fn origin_of(route: &Route) -> QueueOrigin {
    let parts = |target: &Target| (target.source, target.id.clone());
    match route {
        Route::Album(target) => {
            let (source, id) = parts(target);
            QueueOrigin::Album { source, id }
        }
        Route::Artist(target) => {
            let (source, id) = parts(target);
            QueueOrigin::Artist { source, id }
        }
        Route::Playlist(target) => {
            let (source, id) = parts(target);
            QueueOrigin::Playlist { source, id }
        }
        Route::Favorites(source) => QueueOrigin::Favorites(*source),
    }
}

/// The page a queue came from, for loading its songs again. Lists of a whole source have none.
pub fn route_of(origin: &QueueOrigin) -> Option<Route> {
    let target = |source: &SourceKind, id: &str| Target {
        source: *source,
        id: id.to_owned(),
        name: String::new(),
    };
    match origin {
        QueueOrigin::Songs(_) | QueueOrigin::Downloads | QueueOrigin::Files => None,
        QueueOrigin::Favorites(source) => Some(Route::Favorites(*source)),
        QueueOrigin::Playlist { source, id } => Some(Route::Playlist(target(source, id))),
        QueueOrigin::Album { source, id } => Some(Route::Album(target(source, id))),
        QueueOrigin::Artist { source, id } => Some(Route::Artist(target(source, id))),
    }
}

pub const fn source_kind(route: &Route) -> SourceKind {
    match route {
        Route::Album(target) | Route::Artist(target) | Route::Playlist(target) => target.source,
        Route::Favorites(source) => *source,
    }
}

pub const fn is_collection(route: &Route) -> bool {
    matches!(route, Route::Playlist(_) | Route::Favorites(_))
}

fn namesakes(name: &str) -> TrackPage {
    TrackPage {
        limit: NAMESAKES,
        query: name.to_owned(),
        ..TrackPage::default()
    }
}

/// Loads everything a page shows. Blocks, so it runs on a worker.
pub fn load(source: &dyn MusicSource, route: &Route) -> Result<Music, SourceError> {
    match route {
        Route::Album(target) => {
            let tracks = source.album_tracks(&target.id)?;
            // Only the year is missing without it, so the page opens all the same.
            let albums = source.albums(&namesakes(&target.name)).unwrap_or_default();
            let album = albums.into_iter().find(|album| album.id == target.id);
            Ok(album_music(tracks, album))
        }
        Route::Artist(target) => {
            let detail = source.artist_detail(&target.id)?;
            let artists = source.artists(&namesakes(&target.name)).unwrap_or_default();
            let artist = artists.into_iter().find(|artist| artist.id == target.id);
            Ok(Music {
                tracks: detail.tracks,
                albums: detail.albums,
                picture: artist.and_then(|artist| artist.artwork_url),
                ..Music::default()
            })
        }
        Route::Playlist(target) => Ok(Music {
            tracks: source.playlist_tracks(&target.id)?,
            ..Music::default()
        }),
        Route::Favorites(_) => Ok(Music {
            tracks: source.favorite_tracks()?,
            ..Music::default()
        }),
    }
}

fn album_music(tracks: Vec<Track>, album: Option<AlbumSummary>) -> Music {
    let artist = tracks.first().and_then(|track| track.artist.clone());
    let artist = artist.filter(|_| {
        tracks
            .windows(2)
            .all(|pair| matches!(pair, [left, right] if left.artist == right.artist))
    });
    let picture = tracks.first().and_then(|track| track.artwork_url.clone());
    let (credited, year, cover) = album.map_or((None, None, None), |album| {
        (album.artist, album.year, album.artwork_url)
    });
    Music {
        tracks,
        albums: Vec::new(),
        picture: cover.or(picture),
        artist: credited.or(artist),
        year,
    }
}

impl OpenedPage {
    pub fn new(route: Route) -> Self {
        let origin = origin_of(&route);
        Self {
            key: format!("songs of {origin:?}"),
            route,
            origin,
            contents: Contents::Loading,
            shown: Vec::new(),
            lines: vec![Line::Hero, Line::Loading],
            version: 0,
            expanded: Vec::new(),
        }
    }

    pub const fn music(&self) -> Option<&Music> {
        match &self.contents {
            Contents::Ready(music) => Some(music),
            Contents::Loading | Contents::Failed => None,
        }
    }

    /// Lists its songs again, after they or the way to look at them changed.
    pub fn arrange(&mut self, arrangement: &Arrangement) {
        let Contents::Ready(music) = &self.contents else {
            self.shown.clear();
            self.lines = vec![Line::Hero, Line::Loading];
            self.version += 1;
            return;
        };
        self.shown = if is_collection(&self.route) {
            sorted(found(&music.tracks, &arrangement.query), arrangement.sort)
        } else {
            music.tracks.clone()
        };
        let is_searching = is_collection(&self.route) && !arrangement.query.is_empty();
        let mut lines = if is_searching {
            Vec::new()
        } else {
            vec![Line::Hero]
        };
        lines.extend(match &self.route {
            Route::Artist(target) => {
                let artist = (target.name.as_str(), self.shown.len());
                artist_lines(artist, &music.albums, &self.expanded)
            }
            _ => song_lines(self.shown.len()),
        });
        self.lines = lines;
        self.version += 1;
    }

    /// The line under the title, with only what is known.
    pub fn details(&self) -> String {
        let Some(music) = self.music() else {
            return String::new();
        };
        let songs = Some(music.tracks.len())
            .filter(|count| *count > 0)
            .map(song_count);
        let albums = Some(music.albums.len())
            .filter(|count| *count > 0)
            .map(|count| counted(count, ["album", "albums"]));
        let year = music.year.map(|year| year.to_string());
        let details = [music.artist.clone(), year, albums, songs];
        details
            .into_iter()
            .flatten()
            .collect::<Vec<_>>()
            .join(" · ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::TrackSort;
    use crate::player::test_support::{ids, track, tracks};

    fn target() -> Target {
        Target {
            source: SourceKind::Jellyfin,
            id: "low".to_owned(),
            name: "Low".to_owned(),
        }
    }

    fn by(artist: &str, id: &str) -> Track {
        Track {
            artist: Some(artist.to_owned()),
            ..track(id)
        }
    }

    #[test]
    fn describes_an_album_by_what_is_known() {
        // Given an album whose songs share an artist, and what the source says of it
        let album = AlbumSummary {
            id: "low".to_owned(),
            name: "Low".to_owned(),
            artist: None,
            year: Some(1977),
            artwork_url: None,
        };
        let mut page = OpenedPage::new(Route::Album(target()));

        // When it has loaded
        let songs = vec![by("Anna", "a"), by("Anna", "b")];
        page.contents = Contents::Ready(album_music(songs, Some(album)));

        // Then the line under its title names them all
        assert_eq!(page.details(), "Anna · 1977 · 2 songs");
    }

    #[test]
    fn names_no_artist_for_an_album_of_many() {
        // Given songs by two artists
        let songs = vec![by("Anna", "a"), by("Ben", "b")];

        // When their album has loaded without a summary
        let music = album_music(songs, None);

        // Then neither is named
        assert_eq!(music.artist, None);
    }

    #[test]
    fn searches_and_sorts_a_playlist_but_never_an_album() {
        // Given a playlist and an album with the same songs
        let mut playlist = OpenedPage::new(Route::Playlist(target()));
        let mut album = OpenedPage::new(Route::Album(target()));
        for page in [&mut playlist, &mut album] {
            page.contents = Contents::Ready(Music {
                tracks: tracks(&["bb", "ab", "c"]),
                ..Music::default()
            });
        }

        // When songs with a "b" are searched for, by title
        let arrangement = Arrangement {
            query: "b".to_owned(),
            sort: SortSelection {
                sort: TrackSort::Alphabetical,
                ..SortSelection::default()
            },
        };
        playlist.arrange(&arrangement);
        album.arrange(&arrangement);

        // Then only the playlist follows, and its hero makes room
        assert_eq!(ids(&playlist.shown), ["ab", "bb"]);
        assert_eq!(playlist.lines, [Line::Song(0), Line::Song(1)]);
        assert_eq!(ids(&album.shown), ["bb", "ab", "c"]);
    }

    #[test]
    fn finds_the_page_a_queue_came_from() {
        // Given a playlist's queue
        let origin = origin_of(&Route::Playlist(target()));

        // When its page is looked up
        let route = route_of(&origin).unwrap();

        // Then it is the same list, and the whole library has no page
        assert_eq!(origin_of(&route), origin);
        assert_eq!(route_of(&QueueOrigin::Downloads), None);
    }
}
