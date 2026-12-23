//! Where pages were scrolled to, so that going back finds them as they were left.

use std::collections::HashMap;

/// One page's place. It is on screen from one turn of the pages to the next.
#[derive(Debug)]
struct Visit {
    first_turn: u32,
    turn: u32,
    offset: f32,
    was_scrolled: bool,
}

#[derive(Debug, Default)]
pub struct Visits(HashMap<String, Visit>);

impl Visits {
    /// Remembers how far `page` is scrolled. Returns where to scroll to when it is back on screen.
    pub fn note(&mut self, page: &str, turn: u32, offset: f32) -> Option<f32> {
        let Some(visit) = self.0.get_mut(page) else {
            let visit = Visit {
                first_turn: turn,
                turn,
                offset,
                was_scrolled: false,
            };
            self.0.insert(page.to_owned(), visit);
            return None;
        };
        if visit.turn == turn {
            visit.offset = offset;
            visit.was_scrolled |= offset > 0.0;
            return None;
        }
        visit.turn = turn;
        (visit.offset > 0.0).then_some(visit.offset)
    }

    /// Whether `page` has neither been left nor scrolled yet, so what it shows is new.
    pub fn is_new(&self, page: &str, turn: u32) -> bool {
        self.0
            .get(page)
            .is_none_or(|visit| visit.first_turn == turn && !visit.was_scrolled)
    }

    /// Starts `page` from its top the next time.
    pub fn forget(&mut self, page: &str) {
        self.0.remove(page);
    }
}

#[cfg(test)]
mod tests {
    use super::Visits;

    #[test]
    fn returns_to_the_place_a_page_was_left_at() {
        // Given a page scrolled down and then left
        let mut visits = Visits::default();
        visits.note("home", 1, 0.0);
        visits.note("home", 1, 640.0);

        // When it is back on screen, at its top at first
        let place = visits.note("home", 3, 0.0);

        // Then it scrolls to where it was, once
        assert_eq!(place, Some(640.0));
        assert_eq!(visits.note("home", 3, 640.0), None);
        assert!(!visits.is_new("home", 3));
    }

    #[test]
    fn starts_a_forgotten_page_at_its_top() {
        // Given a page scrolled down
        let mut visits = Visits::default();
        visits.note("home", 1, 0.0);
        visits.note("home", 1, 640.0);

        // When it is forgotten and shown again
        visits.forget("home");

        // Then it stays at its top and arrives as if new
        assert_eq!(visits.note("home", 2, 0.0), None);
        assert!(visits.is_new("home", 2));
    }
}
