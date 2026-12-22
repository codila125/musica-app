//! The order a list of songs is in, and the card that changes it.

use rune::{El, Tx, col, row};

use super::choice::{Segment, SegmentedChoice};
use super::overlay::{Overlay, Place};
use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::Availability;
use super::theme::{PRESS_SIZE, Theme};
use super::words::Lettering;
use crate::music::track::{SortDirection, SortSelection, TrackSort};

const TITLE: &str = "Sort songs";
const TITLE_GAP: f32 = 8.0;
const FIELD_HEIGHT: f32 = 64.0;
const FIELD_GAP: f32 = 12.0;
const ORDERS_WIDTH: f32 = 184.0;
const CONTROL_GAP: f32 = 6.0;
const CONTROL_END: f32 = 12.0;
/// Shifts the control so the drawn arrows, not the empty space around them, meet the margin.
const CONTROL_SHIFT: f32 = -3.0;

struct SortField {
    sort: TrackSort,
    label: &'static str,
    /// The usual way round comes first.
    orders: [Segment<SortDirection>; 2],
}

const fn order(value: SortDirection, label: &'static str) -> Segment<SortDirection> {
    Segment { value, label }
}

static SORT_FIELDS: [SortField; 3] = [
    SortField {
        sort: TrackSort::Alphabetical,
        label: "Title",
        orders: [
            order(SortDirection::Ascending, "A–Z"),
            order(SortDirection::Descending, "Z–A"),
        ],
    },
    SortField {
        sort: TrackSort::Date,
        label: "Date added",
        orders: [
            order(SortDirection::Descending, "Newest"),
            order(SortDirection::Ascending, "Oldest"),
        ],
    },
    SortField {
        sort: TrackSort::Length,
        label: "Duration",
        orders: [
            order(SortDirection::Ascending, "Shortest"),
            order(SortDirection::Descending, "Longest"),
        ],
    },
];

/// What the current order is called.
pub fn order_label(selection: SortSelection) -> &'static str {
    SORT_FIELDS
        .iter()
        .find(|field| field.sort == selection.sort)
        .and_then(|field| {
            field
                .orders
                .iter()
                .find(|order| order.value == selection.direction)
        })
        .map_or("", |order| order.label)
}

impl Theme {
    /// The current order of a list of songs; pressing it opens the other orders.
    pub fn sort_control<S: 'static>(
        &self,
        selection: SortSelection,
        on_open: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let current = order_label(selection);
        let control = row()
            .h(PRESS_SIZE)
            .items_center()
            .gap(CONTROL_GAP)
            .ml(CONTROL_SHIFT)
            .pr(CONTROL_END)
            .child(self.glyph(Glyph::SwapVert, 20.0, Ink::TextSecondary))
            .child(self.whole_words(current, Lettering::SmallBold, Ink::TextSecondary));
        self.pressable(control, Availability::Ready, on_open)
            .key(TITLE)
            .label(format!("{TITLE}, currently {current}"))
    }

    /// The card with every order, below the control that opened it.
    pub fn sort_card<S: 'static>(
        &self,
        selection: SortSelection,
        on_select: impl Fn(&mut S, SortSelection, &mut Tx) + Clone + 'static,
        on_close: impl Fn(&mut S) + 'static,
    ) -> El {
        let fields = SORT_FIELDS.iter().map(|field| {
            let on_select = on_select.clone();
            let sort = field.sort;
            let is_current = sort == selection.sort;
            let orders = SegmentedChoice {
                label: field.label,
                segments: &field.orders,
                selection: is_current.then_some(selection.direction),
                material: Material::Cloth,
            };
            row()
                .w_full()
                .h(FIELD_HEIGHT)
                .items_center()
                .gap(FIELD_GAP)
                .child(
                    self.words(field.label, Lettering::Name, Ink::Text)
                        .grow(1.0),
                )
                .child(
                    orders
                        .show(self, move |state: &mut S, direction, tx| {
                            on_select(state, SortSelection { sort, direction }, tx);
                        })
                        .w(ORDERS_WIDTH),
                )
        });
        let content = col()
            .w_full()
            .child(self.overlay_title(TITLE).mb(TITLE_GAP))
            .children(fields);
        let card = Overlay {
            label: "Orders",
            place: Place::Under(TITLE.to_owned()),
        };
        card.show(self, content, on_close)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_every_order() {
        // Given both ways round of every way to sort
        let sorts = [TrackSort::Alphabetical, TrackSort::Date, TrackSort::Length];
        let directions = [SortDirection::Ascending, SortDirection::Descending];

        // When each is named
        let names = sorts
            .map(|sort| directions.map(|direction| order_label(SortSelection { sort, direction })));

        // Then the names say what comes first
        assert_eq!(
            names,
            [
                ["A–Z", "Z–A"],
                ["Oldest", "Newest"],
                ["Shortest", "Longest"]
            ]
        );
    }
}
