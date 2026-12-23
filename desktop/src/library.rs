//! Albums and artists, and what every page that lists music shares: rows of songs, their
//! queues, the search, and the way back to where a page was scrolled.

mod browse_row;
mod collection_hero;
#[cfg(debug_assertions)]
pub mod demo;
mod endless_shuffle;
mod finding;
mod hero;
mod hero_words;
pub mod lines;
pub mod long_list;
pub mod look;
pub mod navigating;
pub mod opened;
mod opened_page;
mod opened_view;
mod playing_bars;
pub mod search;
pub mod song_order;
pub mod song_queue;
pub mod song_row;
pub mod sorting;
pub mod visits;

pub use browse_row::{ARTIST_ROW_HEIGHT, BrowseRow};
pub use finding::Destination;
pub use opened_view::show as show_opened;

use opened::OpenedPages;
use search::Search;
use sorting::SortCard;
use visits::Visits;

use crate::player::random_queue::RandomQueue;

#[cfg(test)]
mod tests;

#[derive(Debug, Default)]
pub struct Library {
    pub opened: OpenedPages,
    pub search: Search,
    pub visits: Visits,
    /// The songs of the last shuffle, which play in place of their page's own.
    pub random: RandomQueue,
    pub sort_card: SortCard,
}
