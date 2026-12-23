//! Searching and ordering songs that are all here already, and how they are counted.

use std::cmp::Ordering;

use crate::music::{SortDirection, SortSelection, Track, TrackSort};

pub fn sorted(mut tracks: Vec<Track>, selection: SortSelection) -> Vec<Track> {
    let directed = |order: Ordering| match selection.direction {
        SortDirection::Ascending => order,
        SortDirection::Descending => order.reverse(),
    };
    match selection.sort {
        TrackSort::Date => tracks.sort_by(|left, right| {
            let saved = left.downloaded_at.cmp(&right.downloaded_at);
            directed(saved.then_with(|| left.added_at.cmp(&right.added_at)))
        }),
        TrackSort::Length => {
            tracks.sort_by(|left, right| directed(left.duration_ms.cmp(&right.duration_ms)));
        }
        TrackSort::Alphabetical => {
            tracks.sort_by_cached_key(|track| track.title.to_lowercase());
            if selection.direction == SortDirection::Descending {
                tracks.reverse();
            }
        }
    }
    tracks
}

/// The songs whose title or artist holds `query`, in any case.
pub fn found(tracks: &[Track], query: &str) -> Vec<Track> {
    let query = query.trim().to_lowercase();
    let holds = |text: &str| text.to_lowercase().contains(&query);
    tracks
        .iter()
        .filter(|track| {
            query.is_empty() || holds(&track.title) || track.artist.as_deref().is_some_and(holds)
        })
        .cloned()
        .collect()
}

pub fn song_count(count: usize) -> String {
    counted(count, ["song", "songs"])
}

pub fn counted(count: usize, [one, many]: [&str; 2]) -> String {
    format!("{count} {}", if count == 1 { one } else { many })
}

/// Minutes and seconds, such as "3:07".
pub fn duration(duration_ms: u64) -> String {
    let seconds = (duration_ms + 500) / 1000;
    format!("{}:{:02}", seconds / 60, seconds % 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::player::test_support::{ids, track, tracks};

    #[test]
    fn puts_the_song_saved_last_first() {
        // Given songs saved at different times, one of them unknown
        let saved = |id: &str, at| Track {
            downloaded_at: at,
            ..track(id)
        };
        let songs = vec![saved("a", Some(1)), saved("b", None), saved("c", Some(9))];

        // When the newest is wanted first
        let selection = SortSelection {
            sort: TrackSort::Date,
            direction: SortDirection::Descending,
        };

        // Then the unknown one is last
        assert_eq!(ids(&sorted(songs, selection)), ["c", "a", "b"]);
    }

    #[test]
    fn sorts_titles_whatever_their_case() {
        // Given titles in capitals and small letters
        let songs = tracks(&["b", "A", "c"]);

        // When they are sorted by title
        let songs = sorted(songs, SortSelection::default());

        // Then the case makes no difference
        assert_eq!(ids(&songs), ["A", "b", "c"]);
    }

    #[test]
    fn finds_songs_by_title_or_artist() {
        // Given a song by an artist and another with that word in its title
        let by_artist = Track {
            artist: Some("Blue Sky".to_owned()),
            ..track("a")
        };
        let songs = vec![by_artist, track("So BLUE"), track("c")];

        // When that word is searched for
        let found = found(&songs, " blue ");

        // Then both are found
        assert_eq!(ids(&found), ["a", "So BLUE"]);
    }

    #[test]
    fn counts_and_times_songs_in_words() {
        // Given one song, many songs, and some lengths
        let counts = [1, 12].map(song_count);

        // When they are written out
        let times = [187_000, 59_600, 3_600_000].map(duration);

        // Then they read naturally
        assert_eq!(counts, ["1 song", "12 songs"]);
        assert_eq!(times, ["3:07", "1:00", "60:00"]);
    }
}
