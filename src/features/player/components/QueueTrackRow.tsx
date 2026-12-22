import { SymbolView } from 'expo-symbols';
import { memo, type NamedExoticComponent, type ReactElement, useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

export const QUEUE_ROW_HEIGHT = 64;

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

type QueueTrackRowProps = {
  readonly track: Track;
  readonly onSelect?: (track: Track) => void;
  readonly onRemove?: (track: Track) => void;
  readonly dragHandlers?: QueueDragHandlers;
  readonly isDragging?: boolean;
  readonly dragOffsetY?: number;
};

export const QueueTrackRow: NamedExoticComponent<QueueTrackRowProps> = memo(function QueueTrackRow({
  track,
  onSelect,
  onRemove,
  dragHandlers,
  isDragging = false,
  dragOffsetY = 0,
}: QueueTrackRowProps): ReactElement {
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
});
