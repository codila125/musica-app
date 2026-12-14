import { SymbolView } from 'expo-symbols';
import {
  memo,
  type NamedExoticComponent,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { FlatListProps, ListRenderItem } from 'react-native';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { moveTrackToIndex } from '@/features/player/queue.service';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { ScrollPanel } from './ScrollPanel';

const QUEUE_ROW_HEIGHT = 64;
const getQueueTrackLayout: NonNullable<FlatListProps<Track>['getItemLayout']> = (_data, index) => ({
  length: QUEUE_ROW_HEIGHT,
  offset: QUEUE_ROW_HEIGHT * index,
  index,
});
const getQueueTrackKey = (track: Track): string => track.playlistEntryId ?? track.id;

type UpNextPanelProps = {
  readonly currentTrack: Track;
  readonly upcomingTracks: readonly Track[];
  readonly onSelectTrack: (track: Track) => void;
  readonly onRemoveTrack?: (track: Track) => void;
  readonly onReorderTrack?: (track: Track, targetIndex: number) => void;
  readonly onDragStateChange?: (isDragging: boolean) => void;
  readonly onDragPositionChange?: (pageY: number | null) => void;
  readonly onAutoScroll?: (offsetDelta: number) => void;
  readonly dragPositionY?: number | null;
  readonly scrollEnabled?: boolean;
  readonly autoScrollOffset?: number;
};

type QueueDragHandlers = {
  readonly onStart: (trackId: string, pageY: number) => void;
  readonly onMove: (trackId: string, deltaY: number, pageY: number) => void;
  readonly onEnd: (trackId: string) => void;
  readonly onAccessibleMove: (trackId: string, direction: -1 | 1) => void;
};

function QueueDragHandle({
  track,
  handlers,
}: {
  readonly track: Track;
  readonly handlers: QueueDragHandlers;
}): ReactElement {
  const { onStart, onMove, onEnd } = handlers;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (_event, gestureState) => onStart(track.id, gestureState.moveY),
        onPanResponderMove: (_event, gestureState) =>
          onMove(track.id, gestureState.dy, gestureState.moveY),
        onPanResponderRelease: () => onEnd(track.id),
        onPanResponderTerminate: () => onEnd(track.id),
      }),
    [onEnd, onMove, onStart, track.id],
  );
  const theme = useTheme();

  return (
    <View
      {...panResponder.panHandlers}
      testID={`queue-drag-handle-${track.id}`}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Reorder ${track.title}`}
      accessibilityHint="Drag to reorder, or use the move up and move down actions"
      accessibilityActions={[
        { name: 'decrement', label: 'Move up' },
        { name: 'increment', label: 'Move down' },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'decrement') {
          handlers.onAccessibleMove(track.id, -1);
        } else if (event.nativeEvent.actionName === 'increment') {
          handlers.onAccessibleMove(track.id, 1);
        }
      }}
      style={styles.dragHandle}
    >
      <SymbolView
        name={{ ios: 'line.3.horizontal', android: 'drag_indicator', web: 'drag_indicator' }}
        size={20}
        tintColor={theme.textSecondary}
      />
    </View>
  );
}

const QueueTrackRow = memo(function QueueTrackRow({
  track,
  onSelect,
  onRemove,
  dragHandlers,
  isDragging = false,
  dragOffsetY = 0,
}: {
  readonly track: Track;
  readonly onSelect?: (track: Track) => void;
  readonly onRemove?: (track: Track) => void;
  readonly dragHandlers?: QueueDragHandlers;
  readonly isDragging?: boolean;
  readonly dragOffsetY?: number;
}): ReactElement {
  const theme = useTheme();
  const content = (
    <>
      <TrackArtwork track={track} />
      <View style={styles.trackText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {track.title}
        </ThemedText>
        {track.artist ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {track.artist}
          </ThemedText>
        ) : null}
      </View>
    </>
  );

  return (
    <View
      testID={`queue-track-row-${track.id}`}
      style={[
        styles.trackRow,
        isDragging && styles.draggingRow,
        isDragging && { transform: [{ translateY: dragOffsetY }] },
      ]}
    >
      {dragHandlers ? <QueueDragHandle track={track} handlers={dragHandlers} /> : null}
      {onSelect ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${track.title}`}
          onPress={() => onSelect(track)}
          style={styles.trackContent}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.trackContent}>{content}</View>
      )}
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${track.title} from Up Next`}
          hitSlop={Spacing.one}
          onPress={() => onRemove(track)}
          style={styles.removeButton}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={18}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      ) : null}
    </View>
  );
});

export const UpNextPanel: NamedExoticComponent<UpNextPanelProps> = memo(function UpNextPanel({
  currentTrack,
  upcomingTracks,
  onSelectTrack,
  onRemoveTrack,
  onReorderTrack,
  onDragStateChange,
  onDragPositionChange,
  onAutoScroll,
  dragPositionY = null,
  scrollEnabled = true,
  autoScrollOffset = 0,
}: UpNextPanelProps): ReactElement {
  const [displayTracks, setDisplayTracks] = useState(upcomingTracks);
  const [draggedTrackId, setDraggedTrackId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const displayTracksRef = useRef(upcomingTracks);
  const draggedTrackIdRef = useRef<string | null>(null);
  const dragOriginIndexRef = useRef<number | null>(null);
  const dragOriginAutoScrollOffsetRef = useRef(autoScrollOffset);
  const dragDistanceRef = useRef(0);
  const autoScrollOffsetRef = useRef(autoScrollOffset);
  autoScrollOffsetRef.current = autoScrollOffset;

  useEffect(() => {
    displayTracksRef.current = upcomingTracks;
    draggedTrackIdRef.current = null;
    dragOriginIndexRef.current = null;
    dragOriginAutoScrollOffsetRef.current = autoScrollOffsetRef.current;
    dragDistanceRef.current = 0;
    setDisplayTracks(upcomingTracks);
    setDraggedTrackId(null);
    setDragOffsetY(0);
    onDragStateChange?.(false);
    onDragPositionChange?.(null);
  }, [onDragPositionChange, onDragStateChange, upcomingTracks]);

  const handleDragStart = useCallback(
    (trackId: string, pageY: number): void => {
      const startIndex = displayTracksRef.current.findIndex((track) => track.id === trackId);
      if (startIndex === -1) return;

      draggedTrackIdRef.current = trackId;
      dragOriginIndexRef.current = startIndex;
      dragOriginAutoScrollOffsetRef.current = autoScrollOffsetRef.current;
      dragDistanceRef.current = 0;
      setDraggedTrackId(trackId);
      setDragOffsetY(0);
      onDragStateChange?.(true);
      onDragPositionChange?.(pageY);
    },
    [onDragPositionChange, onDragStateChange],
  );

  const moveDisplayedTrack = useCallback((trackId: string, targetIndex: number): boolean => {
    const tracks = displayTracksRef.current;
    const nextTracks = moveTrackToIndex(tracks, trackId, targetIndex);
    if (nextTracks === tracks) return false;

    displayTracksRef.current = nextTracks;
    setDisplayTracks(nextTracks);
    return true;
  }, []);

  const updateDraggedTrackPosition = useCallback(
    (trackId: string, effectiveDeltaY: number): void => {
      const startIndex = dragOriginIndexRef.current;
      if (draggedTrackIdRef.current !== trackId || startIndex === null) return;

      const targetIndex = Math.max(
        0,
        Math.min(
          displayTracksRef.current.length - 1,
          startIndex + Math.round(effectiveDeltaY / QUEUE_ROW_HEIGHT),
        ),
      );
      moveDisplayedTrack(trackId, targetIndex);
      setDragOffsetY(effectiveDeltaY - (targetIndex - startIndex) * QUEUE_ROW_HEIGHT);
    },
    [moveDisplayedTrack],
  );

  const handleDragMove = useCallback(
    (trackId: string, deltaY: number, pageY: number): void => {
      if (draggedTrackIdRef.current !== trackId) return;

      dragDistanceRef.current = deltaY;
      const scrollDelta = autoScrollOffsetRef.current - dragOriginAutoScrollOffsetRef.current;
      updateDraggedTrackPosition(trackId, deltaY + scrollDelta);
      onDragPositionChange?.(pageY);
    },
    [onDragPositionChange, updateDraggedTrackPosition],
  );

  useEffect(() => {
    const draggedTrackId = draggedTrackIdRef.current;
    if (!draggedTrackId) return;

    const scrollDelta = autoScrollOffset - dragOriginAutoScrollOffsetRef.current;
    updateDraggedTrackPosition(draggedTrackId, dragDistanceRef.current + scrollDelta);
  }, [autoScrollOffset, updateDraggedTrackPosition]);

  const handleDragEnd = useCallback(
    (trackId: string): void => {
      const draggedId = draggedTrackIdRef.current;
      const startIndex = dragOriginIndexRef.current;
      if (draggedId === trackId && startIndex !== null) {
        const scrollDelta = autoScrollOffsetRef.current - dragOriginAutoScrollOffsetRef.current;
        updateDraggedTrackPosition(trackId, dragDistanceRef.current + scrollDelta);
      }
      const targetIndex = displayTracksRef.current.findIndex((track) => track.id === trackId);
      const draggedTrack = displayTracksRef.current[targetIndex];

      draggedTrackIdRef.current = null;
      dragOriginIndexRef.current = null;
      dragDistanceRef.current = 0;
      setDraggedTrackId(null);
      setDragOffsetY(0);
      onDragStateChange?.(false);
      onDragPositionChange?.(null);

      if (
        draggedId !== trackId ||
        startIndex === null ||
        targetIndex === -1 ||
        targetIndex === startIndex ||
        !draggedTrack
      ) {
        return;
      }
      onReorderTrack?.(draggedTrack, targetIndex);
    },
    [onDragPositionChange, onDragStateChange, onReorderTrack, updateDraggedTrackPosition],
  );

  const handleAccessibleMove = useCallback(
    (trackId: string, direction: -1 | 1): void => {
      const currentIndex = displayTracksRef.current.findIndex((track) => track.id === trackId);
      const targetIndex = currentIndex + direction;
      if (currentIndex === -1 || !moveDisplayedTrack(trackId, targetIndex)) return;

      const movedTrack = displayTracksRef.current[targetIndex];
      if (movedTrack) onReorderTrack?.(movedTrack, targetIndex);
    },
    [moveDisplayedTrack, onReorderTrack],
  );

  const dragHandlers = useMemo(
    () =>
      onReorderTrack
        ? {
            onStart: handleDragStart,
            onMove: handleDragMove,
            onEnd: handleDragEnd,
            onAccessibleMove: handleAccessibleMove,
          }
        : undefined,
    [handleAccessibleMove, handleDragEnd, handleDragMove, handleDragStart, onReorderTrack],
  );
  const renderItem = useCallback<ListRenderItem<Track>>(
    ({ item: track }) => {
      const isDragging = draggedTrackId === track.id;
      return (
        <QueueTrackRow
          track={track}
          onSelect={onSelectTrack}
          onRemove={onRemoveTrack}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          dragOffsetY={isDragging ? dragOffsetY : 0}
        />
      );
    },
    [dragHandlers, draggedTrackId, dragOffsetY, onRemoveTrack, onSelectTrack],
  );
  const listHeader = useMemo(
    () => (
      <View>
        <ThemedText type="smallBold" themeColor="textSecondary">
          Currently playing
        </ThemedText>
        <QueueTrackRow track={currentTrack} />
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.nextHeading}>
          Next in queue
        </ThemedText>
      </View>
    ),
    [currentTrack],
  );

  return (
    <ScrollPanel
      scrollEnabled={scrollEnabled}
      dragPositionY={dragPositionY}
      onAutoScroll={onAutoScroll}
      list={{
        data: displayTracks,
        keyExtractor: getQueueTrackKey,
        getItemLayout: getQueueTrackLayout,
        renderItem,
        ListHeaderComponent: listHeader,
        ListEmptyComponent: (
          <ThemedText type="small" themeColor="textSecondary" style={styles.emptyMessage}>
            No upcoming tracks
          </ThemedText>
        ),
      }}
    />
  );
});

const styles = StyleSheet.create({
  trackRow: {
    minHeight: QUEUE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  draggingRow: {
    opacity: 0.65,
  },
  dragHandle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackContent: {
    flex: 1,
    minWidth: 0,
    minHeight: QUEUE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackText: {
    flex: 1,
  },
  nextHeading: {
    marginTop: Spacing.four,
  },
  emptyMessage: {
    paddingVertical: Spacing.three,
  },
});
