//! What an album, artist or playlist page shows, line by line.

use crate::music::AlbumSummary;

/// How many entries of a section an artist page shows before "Show all".
const PREVIEW_SIZE: usize = 5;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Section {
    Songs,
    Albums,
    AppearsOn,
}

impl Section {
    pub const fn title(self) -> &'static str {
        match self {
            Self::Songs => "Songs",
            Self::Albums => "Albums",
            Self::AppearsOn => "Appears on",
        }
    }
}

/// One line. Songs and albums are named by their place among the page's own.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Line {
    /// The picture, title and buttons at the top.
    Hero,
    Loading,
    /// Said when there is nothing to list.
    Empty,
    Heading(Section),
    Song(usize),
    Album(usize),
    ShowAll(Section),
}

/// The lines of a page that only lists songs.
pub fn song_lines(count: usize) -> Vec<Line> {
    if count == 0 {
        return vec![Line::Empty];
    }
    (0..count).map(Line::Song).collect()
}

/// Whether the source credits the album to someone else than the artist.
fn is_by_another(album: &AlbumSummary, artist: &str) -> bool {
    let credited = album.artist.as_deref();
    credited.is_some_and(|name| name.to_lowercase() != artist.to_lowercase())
}

/// An artist's songs, their albums and the others they appear on, each cut short until all of
/// it is asked for.
pub fn artist_lines(
    (artist, song_count): (&str, usize),
    albums: &[AlbumSummary],
    expanded: &[Section],
) -> Vec<Line> {
    let places = |is_wanted: fn(&AlbumSummary, &str) -> bool| {
        let places = albums.iter().enumerate();
        let found = places.filter(move |(_, album)| is_wanted(album, artist));
        found
            .map(|(place, _)| Line::Album(place))
            .collect::<Vec<_>>()
    };
    let sections = [
        (Section::Songs, (0..song_count).map(Line::Song).collect()),
        (
            Section::Albums,
            places(|album, artist| !is_by_another(album, artist)),
        ),
        (Section::AppearsOn, places(is_by_another)),
    ];
    let mut lines = Vec::new();
    for (section, mut entries) in sections {
        if entries.is_empty() {
            continue;
        }
        lines.push(Line::Heading(section));
        let is_cut = entries.len() > PREVIEW_SIZE && !expanded.contains(&section);
        if is_cut {
            entries.truncate(PREVIEW_SIZE);
        }
        lines.append(&mut entries);
        if is_cut {
            lines.push(Line::ShowAll(section));
        }
    }
    if lines.is_empty() {
        lines.push(Line::Empty);
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;

    fn album(artist: Option<&str>) -> AlbumSummary {
        AlbumSummary {
            id: "id".to_owned(),
            name: "Low".to_owned(),
            artist: artist.map(str::to_owned),
            year: None,
            artwork_url: None,
        }
    }

    #[test]
    fn sets_albums_of_others_apart() {
        // Given an artist's album, one without a credit and one by another
        let albums = [album(Some("ANNA")), album(Some("Ben")), album(None)];

        // When Anna's page is laid out
        let lines = artist_lines(("Anna", 1), &albums, &[]);

        // Then the one by another stands under its own heading
        let expected = [
            Line::Heading(Section::Songs),
            Line::Song(0),
            Line::Heading(Section::Albums),
            Line::Album(0),
            Line::Album(2),
            Line::Heading(Section::AppearsOn),
            Line::Album(1),
        ];
        assert_eq!(lines, expected);
    }

    #[test]
    fn shows_five_songs_until_all_are_asked_for() {
        // Given an artist with seven songs
        let short = artist_lines(("Anna", 7), &[], &[]);

        // When every song is asked for
        let whole = artist_lines(("Anna", 7), &[], &[Section::Songs]);

        // Then the heading, five songs and the button become the heading and seven songs
        assert_eq!((short.len(), whole.len()), (7, 8));
        assert_eq!(short.last(), Some(&Line::ShowAll(Section::Songs)));
    }

    #[test]
    fn says_when_there_is_nothing() {
        // Given an artist without songs or albums
        let artist = ("Anna", 0);

        // When the page is laid out
        let lines = artist_lines(artist, &[], &[]);

        // Then it says so, as an empty playlist does
        assert_eq!(lines, [Line::Empty]);
        assert_eq!(song_lines(0), [Line::Empty]);
    }
}
