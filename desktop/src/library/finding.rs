//! From a song to its album or artist. Songs only carry the names, so the source is searched.

use rune::Tx;

use crate::music::{MusicSource, SourceError, Track, TrackPage};
use crate::shell::route::{Route, Target};
use crate::state::State;
use crate::state::paged_list::PAGE_SIZE;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Destination {
    Album,
    Artist,
}

fn is_same(left: &str, right: &str) -> bool {
    left.trim().to_lowercase() == right.trim().to_lowercase()
}

/// An id and a name.
type Found = (String, String);

/// The album or artist `track` belongs to. Blocks, so it runs on a worker.
fn find(
    source: &dyn MusicSource,
    track: &Track,
    destination: Destination,
) -> Result<Option<Found>, SourceError> {
    let search = |name: &str| TrackPage {
        limit: PAGE_SIZE,
        query: name.to_owned(),
        ..TrackPage::default()
    };
    match destination {
        Destination::Album => {
            let name = track.album.as_deref().unwrap_or_default();
            let mut albums = source.albums(&search(name))?;
            albums.retain(|album| is_same(&album.name, name));
            let is_by_artist = |credited: &Option<String>| {
                let artist = track.artist.as_deref();
                matches!((credited, artist), (Some(left), Some(right)) if is_same(left, right))
            };
            // Compilations are credited to nobody in particular, so any namesake has to do.
            let exact = albums.iter().position(|album| is_by_artist(&album.artist));
            let album = albums.into_iter().nth(exact.unwrap_or(0));
            Ok(album.map(|album| (album.id, album.name)))
        }
        Destination::Artist => {
            let name = track.artist.as_deref().unwrap_or_default();
            let artists = source.artists(&search(name))?;
            let artist = artists
                .into_iter()
                .find(|artist| is_same(&artist.name, name));
            Ok(artist.map(|artist| (artist.id, artist.name)))
        }
    }
}

impl State {
    pub fn open_from_song(&mut self, track: &Track, destination: Destination) {
        let Some(source) = self.sources.active() else {
            return;
        };
        let kind = source.kind();
        let track = track.clone();
        self.ask(
            move || find(&*source, &track, destination),
            move |state, found, tx: &mut Tx| {
                if let Ok(Some((id, name))) = found {
                    let target = Target {
                        source: kind,
                        id,
                        name,
                    };
                    state.open_page(match destination {
                        Destination::Album => Route::Album(target),
                        Destination::Artist => Route::Artist(target),
                    });
                    return;
                }
                let title = match destination {
                    Destination::Album => "Couldn’t find this album",
                    Destination::Artist => "Couldn’t find this artist",
                };
                state.notify_failure(title, tx);
            },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::AlbumSummary;
    use crate::player::test_support::track;
    use crate::state::testing::{Bench, FakeSource};

    fn album(id: &str, artist: &str) -> AlbumSummary {
        AlbumSummary {
            id: id.to_owned(),
            name: "Greatest Hits".to_owned(),
            artist: Some(artist.to_owned()),
            year: None,
            artwork_url: None,
        }
    }

    fn a_song() -> Track {
        Track {
            album: Some("Greatest Hits".to_owned()),
            artist: Some("Anna".to_owned()),
            ..track("a")
        }
    }

    #[test]
    fn opens_the_album_of_the_songs_own_artist() {
        // Given two albums with the same name
        let mut source = FakeSource::default();
        source.albums = vec![album("bens", "Ben"), album("annas", "anna")];
        let mut bench = Bench::with_source(source);

        // When the listener goes to the album of a song by Anna
        bench.state.open_from_song(&a_song(), Destination::Album);
        bench.settle();

        // Then hers is open
        let route = bench.state.navigation.route();
        assert!(matches!(route, Some(Route::Album(target)) if target.id == "annas"));
    }

    #[test]
    fn says_so_when_there_is_no_such_artist() {
        // Given a source that knows no artists
        let mut bench = Bench::with_source(FakeSource::default());

        // When the listener goes to the artist of a song
        bench.state.open_from_song(&a_song(), Destination::Artist);
        bench.settle();

        // Then no page opens and a notice says why
        assert_eq!(bench.state.navigation.route(), None);
        assert!(bench.state.notices.current().is_some());
    }
}
