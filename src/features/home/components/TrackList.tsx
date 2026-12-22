import { memo, type NamedExoticComponent, type ReactElement, useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { type TrackRowHandlers, useTrackRows } from '@/features/home/hooks/use-track-rows';
import { ListMessage } from '@/shared/components/ListMessage';
import { Spinner } from '@/shared/components/Spinner';
import { useDock } from '@/shared/layout/dock';
import { ROWS_PER_BATCH } from '@/shared/layout/list-batches';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import type { Track } from '@/shared/types/track';

import { ArrivingRow } from './ArrivingRow';

/** Enough to fill a tall phone at once. */
const INITIAL_ROWS = 12;
const LIST_END_GAP = 16;

type TrackListProps = TrackRowHandlers & {
  readonly tracks: readonly Track[];
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly onLoadMore?: () => void;
  /** Numbers the songs of one album instead of showing covers, in one column at every size. */
  readonly isNumbered?: boolean;
  /** Keeps one column at every size, for songs whose order matters. */
  readonly isOneColumn?: boolean;
  /** Milliseconds since the first screenful began to arrive; without it the songs are simply there. */
  readonly arrival?: SharedValue<number>;
  /** Scrolls away with the songs, such as a title and its buttons. */
  readonly ListHeaderComponent?: ReactElement;
  /** Said when there are no songs. */
  readonly ListEmptyComponent?: ReactElement;
};

/** Songs in one column, or two on a large screen, with one menu for all of them. */
export const TrackList: NamedExoticComponent<TrackListProps> = memo(function TrackList({
  tracks,
  isLoadingMore,
  hasMore,
  onLoadMore,
  isNumbered = false,
  isOneColumn = isNumbered,
  arrival,
  ListHeaderComponent,
  ListEmptyComponent = (
    <ListMessage title="No songs here" message="Songs will show up here when there are some." />
  ),
  ...handlers
}: TrackListProps) {
  const dock = useDock();
  const windowLayout = useWindowLayout();
  const trackColumns = isOneColumn ? 1 : windowLayout.trackColumns;
  const { renderTrackRow, menu } = useTrackRows(handlers);
  const renderItem = useCallback(
    ({ item, index }: { readonly item: Track; readonly index: number }) => {
      const songRow = renderTrackRow(item, isNumbered ? index + 1 : undefined);
      const row =
        arrival && index < INITIAL_ROWS ? (
          <ArrivingRow index={index} arrival={arrival}>
            {songRow}
          </ArrivingRow>
        ) : (
          songRow
        );
      return trackColumns === 1 ? (
        row
      ) : (
        <View style={{ width: `${100 / trackColumns}%` }}>{row}</View>
      );
    },
    [arrival, isNumbered, renderTrackRow, trackColumns],
  );

  return (
    <>
      <FlatList
        // A list can't change its number of columns once it is on screen.
        key={`columns-${trackColumns}`}
        numColumns={trackColumns}
        style={styles.list}
        contentContainerStyle={{ paddingBottom: dock.nav + dock.player + LIST_END_GAP }}
        data={tracks}
        keyExtractor={(track) => track.playlistEntryId ?? track.id}
        renderItem={renderItem}
        initialNumToRender={INITIAL_ROWS}
        maxToRenderPerBatch={ROWS_PER_BATCH}
        windowSize={5}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onEndReached={hasMore && onLoadMore ? onLoadMore : undefined}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={ListHeaderComponent}
        ListEmptyComponent={ListEmptyComponent}
        ListFooterComponent={
          isLoadingMore ? (
            <View style={styles.footer}>
              <Spinner size={34} />
            </View>
          ) : undefined
        }
      />
      {menu}
    </>
  );
});

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  footer: {
    alignItems: 'center',
    padding: 16,
  },
});
