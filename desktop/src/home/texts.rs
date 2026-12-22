//! What Home says when there is nothing to list.

use crate::music::SourceKind;
use crate::preferences::LibraryView;

pub const VIEWS: [LibraryView; 3] = [
    LibraryView::Tracks,
    LibraryView::Albums,
    LibraryView::Artists,
];

pub const fn view_name(view: LibraryView) -> &'static str {
    match view {
        LibraryView::Tracks => "Songs",
        LibraryView::Albums => "Albums",
        LibraryView::Artists => "Artists",
    }
}

pub const fn placeholder(view: LibraryView) -> &'static str {
    match view {
        LibraryView::Tracks => "Search songs",
        LibraryView::Albums => "Search albums",
        LibraryView::Artists => "Search artists",
    }
}

pub fn failure(source: Option<SourceKind>) -> (&'static str, &'static str) {
    if source == Some(SourceKind::Local) {
        (
            "Can’t load your songs",
            "The music on this computer couldn’t be read.",
        )
    } else {
        (
            "Can’t load your library",
            "Check that your server is on and this computer is connected.",
        )
    }
}

/// The title and message of an empty list, which sends a search on to the other views.
pub fn nothing_here(view: LibraryView, query: &str) -> (String, String) {
    let name = view_name(view).to_lowercase();
    if query.is_empty() {
        return (
            format!("No {name} here"),
            format!("{} will show up here when there are some.", view_name(view)),
        );
    }
    let others: Vec<&str> = VIEWS
        .into_iter()
        .filter(|other| *other != view)
        .map(view_name)
        .collect();
    (
        format!("No {name} found"),
        format!("Check the spelling, or look in {}.", others.join(" and ")),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sends_a_search_on_to_the_other_views() {
        // Given a search for songs that found nothing
        let query = "blue";

        // When Home says so
        let (title, message) = nothing_here(LibraryView::Tracks, query);

        // Then it names where else to look
        assert_eq!(title, "No songs found");
        assert_eq!(
            message,
            "Check the spelling, or look in Albums and Artists."
        );
    }

    #[test]
    fn blames_the_server_only_when_there_is_one() {
        // Given music on this computer and music on a server
        let sources = [SourceKind::Local, SourceKind::Subsonic];

        // When their songs cannot be loaded
        let titles = sources.map(|source| failure(Some(source)).0);

        // Then each says what is wrong
        assert_eq!(titles, ["Can’t load your songs", "Can’t load your library"]);
    }
}
