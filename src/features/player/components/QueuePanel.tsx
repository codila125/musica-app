import {
  type ComponentProps,
  type Context,
  createContext,
  memo,
  type NamedExoticComponent,
  type ReactElement,
  useCallback,
  useContext,
} from 'react';
import { FlatList, type FlatListProps, type ListRenderItem, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import type { Track } from '@/shared/types/track';

import { PanelMessage } from './PanelMessage';
import { QueueTrackRow } from './QueueTrackRow';
import { QUEUE_ROW_HEIGHT } from './queue-row-height';
import { useQueueDrag } from './use-queue-drag';

const getTrackLayout: NonNullable<FlatListProps<Track>['getItemLayout']> = (_data, index) => ({
  length: QUEUE_ROW_HEIGHT,
  offset: QUEUE_ROW_HEIGHT * index,
  index,
});
const getTrackKey = (track: Track): string => track.playlistEntryId ?? track.id;

const DraggedTrackContext: Context<string | null> = createContext<string | null>(null);

type QueueCellProps = ComponentProps<NonNullable<FlatListProps<Track>['CellRendererComponent']>>;

/** Keeps the lifted row above the ones it passes. */
function QueueCell({ item, style, children, onLayout }: QueueCellProps): ReactElement {
  const isLifted = useContext(DraggedTrackContext) === item.id;
  return (
    <View onLayout={onLayout} style={[style, isLifted && styles.liftedCell]}>
      {children}
    </View>
  );
}

type QueuePanelProps = {
  /** Songs after the current one. */
  readonly tracks: readonly Track[];
  readonly isBeside: boolean;
  readonly onSelectTrack: (track: Track) => void;
  readonly onRemoveTrack?: (track: Track) => void;
  readonly onReorderTrack?: (track: Track, targetIndex: number) => void;
};

export const QueuePanel: NamedExoticComponent<QueuePanelProps> = memo(function QueuePanel({
  tracks,
  isBeside,
  onSelectTrack,
  onRemoveTrack,
  onReorderTrack,
}: QueuePanelProps): ReactElement {
  const { displayTracks, draggedTrackId, dragOffsetY, handlers, autoScroll } = useQueueDrag({
    tracks,
    onReorder: onReorderTrack,
  });
  const renderItem = useCallback<ListRenderItem<Track>>(
    ({ item: track }) => {
      const isDragging = draggedTrackId === track.id;
      return (
        <QueueTrackRow
          track={track}
          onSelect={onSelectTrack}
          onRemove={onRemoveTrack}
          dragHandlers={handlers}
          isDragging={isDragging}
          dragOffsetY={isDragging ? dragOffsetY : 0}
        />
      );
    },
    [dragOffsetY, draggedTrackId, handlers, onRemoveTrack, onSelectTrack],
  );

  if (displayTracks.length === 0) {
    return (
      <PanelMessage
        title="Nothing up next"
        message="Choose Play next in any song’s menu to add it here."
        isBeside={isBeside}
      />
    );
  }
  return (
    <View style={styles.panel}>
      <View style={[styles.heading, { paddingHorizontal: isBeside ? 14 : 20 }]}>
        <ThemedText type="section" accessibilityRole="header">
          Next up
        </ThemedText>
        {onReorderTrack ? (
          <ThemedText type="small" themeColor="textSecondary">
            Drag to reorder
          </ThemedText>
        ) : null}
      </View>
      <View
        ref={autoScroll.viewportRef}
        testID="queue-viewport"
        onLayout={autoScroll.onViewportLayout}
        style={styles.panel}
      >
        <DraggedTrackContext value={draggedTrackId}>
          <FlatList
            ref={autoScroll.listRef}
            testID="queue-list"
            data={displayTracks}
            keyExtractor={getTrackKey}
            getItemLayout={getTrackLayout}
            renderItem={renderItem}
            CellRendererComponent={QueueCell}
            initialNumToRender={8}
            windowSize={7}
            scrollEnabled={draggedTrackId === null}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={autoScroll.onContentSizeChange}
            onScroll={autoScroll.onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={styles.content}
          />
        </DraggedTrackContext>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  panel: {
    flex: 1,
  },
  heading: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Lets the last song scroll clear of the fade above the record.
  content: {
    paddingBottom: 48,
  },
  liftedCell: {
    zIndex: 1,
  },
});
