//! Random orders. The randomness is always passed in, so tests can pin it.

/// Given `n`, picks a number below `n`.
pub type PickIndex = Box<dyn FnMut(usize) -> usize + Send>;

/// A picker that gives the same picks for the same `seed` (`SplitMix64`).
pub fn seeded_picker(seed: u64) -> PickIndex {
    let mut state = seed;
    Box::new(move |bound| {
        state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = state;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^= mixed >> 31;
        let bound = u64::try_from(bound).unwrap_or(u64::MAX).max(1);
        usize::try_from(mixed % bound).unwrap_or_default()
    })
}

/// Reorders `items` with a Fisher-Yates pass.
pub fn shuffle<T>(items: &mut [T], pick: &mut PickIndex) {
    for index in (1..items.len()).rev() {
        items.swap(index, pick(index + 1).min(index));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Picking the last candidate would swap each item with itself and prove nothing.
    fn pick_first() -> PickIndex {
        Box::new(|_| 0)
    }

    #[test]
    fn keeps_every_item() {
        // Given a list of items
        let mut items = vec!["a", "b", "c", "d"];

        // When it is shuffled
        shuffle(&mut items, &mut seeded_picker(7));

        // Then the same items are present
        items.sort_unstable();
        assert_eq!(items, ["a", "b", "c", "d"]);
    }

    #[test]
    fn reorders_the_items() {
        // Given a list whose order is known
        let mut items = ["a", "b", "c"];

        // When it is shuffled with a pinned picker
        shuffle(&mut items, &mut pick_first());

        // Then it lands on the permutation that picker produces
        assert_eq!(items, ["b", "c", "a"]);
    }

    #[test]
    fn handles_an_empty_list() {
        // Given nothing to shuffle
        let mut items: [&str; 0] = [];

        // When it is shuffled
        shuffle(&mut items, &mut pick_first());

        // Then the result is empty
        assert_eq!(items.as_slice(), [""; 0]);
    }

    #[test]
    fn a_seeded_picker_stays_in_bounds_and_varies() {
        // Given a seeded picker
        let mut pick = seeded_picker(42);

        // When it picks many times below ten
        let picks: Vec<usize> = (0..1_000).map(|_| pick(10)).collect();

        // Then every number below ten comes up and nothing else
        let mut distinct = picks;
        distinct.sort_unstable();
        distinct.dedup();
        assert_eq!(distinct, (0..10).collect::<Vec<_>>());
    }
}
