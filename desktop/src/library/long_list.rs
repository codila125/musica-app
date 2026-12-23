//! A list that only draws what can be seen, and is found where it was left.

use std::time::Duration;

use rune::{El, FocusGroupAxis, Key, Mods, ScrollPos, ScrollSpec, col};

use super::look::Look;
use crate::state::State;
use crate::ui::motion::Rise;

/// How many entries arrive one after the other; the rest is there at once.
const ARRIVING: usize = 12;
const ARRIVAL_DELAY: Duration = Duration::from_millis(200);
const ARRIVAL_STAGGER: Duration = Duration::from_millis(60);
/// Below the last entry.
const END_ROOM: f32 = 24.0;

/// Scrolls `rows`, a virtual list or grid. The arrow keys move through what can be pressed.
pub fn long_list(look: &Look, (key, label): (&str, &str), rows: El) -> El {
    let remembered = key.to_owned();
    col()
        .key(key.to_owned())
        .w_full()
        .grow(1.0)
        .shrink()
        .min_h(0.0)
        .scroll(ScrollSpec::default())
        .on_scroll_offset_state(move |state: &mut State, position: ScrollPos, tx| {
            let turn = state.navigation.turns();
            let [_, offset] = position.offset;
            match state.library.visits.note(&remembered, turn, offset) {
                Some(place) => tx.scroll_to_instant(remembered.clone(), 0.0, place),
                None => tx.live_only(),
            }
        })
        .child(
            rows.key(format!("rows of {key}"))
                .w_full()
                .role("list")
                .label(label)
                .focus_group()
                .pb(look.bottom + END_ROOM),
        )
}

/// Lets an entry of a page that has just opened rise into place. `place` counts from the top.
pub fn arriving(state: &State, look: &Look, (page, place): (&str, usize), entry: El) -> El {
    let is_new = state.library.visits.is_new(page, state.navigation.turns());
    if !is_new || place >= ARRIVING {
        return entry;
    }
    let stagger = u32::try_from(place).map_or(Duration::ZERO, |place| ARRIVAL_STAGGER * place);
    look.theme
        .motion
        .rise(entry, Rise::after(ARRIVAL_DELAY + stagger))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    Up,
    Down,
}

/// The entry above or below `place`. A last row that is not full takes the step at its end.
fn next_row(place: usize, (count, columns): (usize, usize), step: Step) -> Option<usize> {
    match step {
        Step::Up => place.checked_sub(columns),
        Step::Down => {
            let last = count.checked_sub(1)?;
            (place / columns < last / columns).then(|| (place + columns).min(last))
        }
    }
}

/// Makes the up and down arrows go to the entry above and below in a grid, where the keyboard
/// would only go to the one before and after. `keys` names every entry in order.
pub fn arrows_by_row(
    grid: El,
    columns: usize,
    keys: impl Fn(&State) -> Vec<String> + 'static,
) -> El {
    grid.focus_group_axis(FocusGroupAxis::Both)
        .on_key(move |state: &mut State, event, tx| {
            let step = match event.key {
                Key::Up => Step::Up,
                Key::Down => Step::Down,
                _ => return false,
            };
            if event.mods != Mods::NONE {
                return false;
            }
            let mut keys = keys(state);
            let place = keys
                .iter()
                .position(|key| Some(key.as_str()) == tx.focused());
            let next = place.and_then(|place| next_row(place, (keys.len(), columns), step));
            if let Some(next) = next {
                let key = keys.swap_remove(next);
                tx.scroll_into_view(key.clone());
                tx.focus_when_shown(key, true);
            }
            place.is_some()
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn steps_through_a_grid_by_row() {
        // Given five entries in two columns
        let grid = (5, 2);

        // When the keyboard goes up and down from some of them
        let steps = [
            next_row(0, grid, Step::Down),
            next_row(3, grid, Step::Down),
            next_row(4, grid, Step::Down),
            next_row(4, grid, Step::Up),
            next_row(1, grid, Step::Up),
        ];

        // Then it stays in its column, except where the last row is short
        assert_eq!(steps, [Some(2), Some(4), None, Some(2), None]);
    }
}
