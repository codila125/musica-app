import { type ReactElement, useState } from 'react';
import { type GestureResponderEvent, StyleSheet, View } from 'react-native';

import { PressScale } from '@/shared/motion/PressScale';
import { Sheet } from '@/shared/overlays/Sheet';
import { ANCHORED_CARD_WIDTH, type SheetAnchor } from '@/shared/overlays/sheet-position';
import { SortDirection, type SortSelection, TrackSort } from '@/shared/types/track-sort';

import { Glyph } from './Glyph';
import { SegmentedChoice } from './SegmentedChoice';
import { ThemedText } from './ThemedText';

const TITLE = 'Sort songs';
/** Drops the card below the control instead of over it on wide screens. */
const CARD_DROP = 24;

type SortField = {
  readonly sort: TrackSort;
  readonly label: string;
  /** The usual way round comes first. */
  readonly orders: readonly { readonly value: SortDirection; readonly label: string }[];
};

const SORT_FIELDS: readonly SortField[] = [
  {
    sort: TrackSort.Alphabetical,
    label: 'Title',
    orders: [
      { value: SortDirection.Ascending, label: 'A–Z' },
      { value: SortDirection.Descending, label: 'Z–A' },
    ],
  },
  {
    sort: TrackSort.Date,
    label: 'Date added',
    orders: [
      { value: SortDirection.Descending, label: 'Newest' },
      { value: SortDirection.Ascending, label: 'Oldest' },
    ],
  },
  {
    sort: TrackSort.Length,
    label: 'Duration',
    orders: [
      { value: SortDirection.Ascending, label: 'Shortest' },
      { value: SortDirection.Descending, label: 'Longest' },
    ],
  },
];

function orderLabel({ sort, direction }: SortSelection): string {
  const field = SORT_FIELDS.find((candidate) => candidate.sort === sort);
  return field?.orders.find(({ value }) => value === direction)?.label ?? '';
}

type SortControlProps = {
  /** Null while the songs keep the order their playlist gives them. */
  readonly selection: SortSelection | null;
  readonly onSelect: (selection: SortSelection) => void;
};

/** The current order of a list of songs; pressing it opens the other orders. */
export function SortControl({ selection, onSelect }: SortControlProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<SheetAnchor>();
  const currentOrder = selection === null ? 'Playlist order' : orderLabel(selection);

  const handleOpen = ({ nativeEvent }: GestureResponderEvent): void => {
    // A card opens to the left of its anchor, but this control is on the left edge.
    setAnchor({ x: nativeEvent.pageX + ANCHORED_CARD_WIDTH, y: nativeEvent.pageY + CARD_DROP });
    setIsOpen(true);
  };

  return (
    <>
      <PressScale
        testID="sort-button"
        accessibilityLabel={`${TITLE}, currently ${currentOrder}`}
        onPress={handleOpen}
        style={styles.control}
      >
        <Glyph name="swap-vert" size={20} color="textSecondary" />
        <ThemedText type="smallBold" themeColor="textSecondary">
          {currentOrder}
        </ThemedText>
      </PressScale>
      <Sheet isOpen={isOpen} label={TITLE} anchor={anchor} onClose={() => setIsOpen(false)}>
        <ThemedText type="sheetTitle" accessibilityRole="header" style={styles.title}>
          {TITLE}
        </ThemedText>
        {SORT_FIELDS.map(({ sort, label, orders }) => (
          <View key={sort} style={styles.field}>
            <ThemedText type="name" style={styles.label}>
              {label}
            </ThemedText>
            <SegmentedChoice
              segments={orders}
              selection={sort === selection?.sort ? selection.direction : null}
              label={label}
              onSelect={(direction) => {
                onSelect({ sort, direction });
                setIsOpen(false);
              }}
              style={styles.orders}
            />
          </View>
        ))}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  /** Shifted so the drawn arrows, not the empty space around them, meet the margin. */
  control: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: -3,
    paddingRight: 12,
  },
  title: {
    marginBottom: 8,
  },
  field: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: {
    flexGrow: 1,
    minWidth: 82,
  },
  orders: {
    width: 204,
    flexShrink: 1,
  },
});
