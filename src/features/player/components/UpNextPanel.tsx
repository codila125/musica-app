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
import { StyleSheet, View } from 'react-native';
import { moveTrackToIndex } from '@/features/player/queue.service';
import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { QUEUE_ROW_HEIGHT, QueueTrackRow } from './QueueTrackRow';
import { ScrollPanel } from './ScrollPanel';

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
  nextHeading: {
    marginTop: Spacing.four,
  },
  emptyMessage: {
    paddingVertical: Spacing.three,
  },
});
