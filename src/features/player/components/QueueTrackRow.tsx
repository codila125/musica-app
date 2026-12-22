import { memo, type NamedExoticComponent, type ReactElement, useMemo } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

import { Glyph } from '@/shared/components/Glyph';
import { IconButton, TAP_SIZE } from '@/shared/components/IconButton';
import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { PressScale } from '@/shared/motion/PressScale';
import type { Track } from '@/shared/types/track';

import { QueueSong } from './QueueSong';
import { QUEUE_ROW_HEIGHT } from './queue-row-height';

const LIFTED_TILT = '-1.2deg';

type DragMove = { readonly distance: number; readonly pageY: number };

export type QueueDragHandlers = {
  readonly onStart: (trackId: string, pageY: number) => void;
  readonly onMove: (trackId: string, move: DragMove) => void;
  readonly onEnd: (trackId: string) => void;
  readonly onAccessibleMove: (trackId: string, direction: -1 | 1) => void;
};

type QueueDragHandleProps = {
  readonly track: Track;
  readonly handlers: QueueDragHandlers;
  readonly isDragging: boolean;
};

function QueueDragHandle({ track, handlers, isDragging }: QueueDragHandleProps): ReactElement {
  const { onStart, onMove, onEnd, onAccessibleMove } = handlers;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        // Where the touch began; it has not moved yet, so there is no moveY.
        onPanResponderGrant: (_event, { y0 }) => onStart(track.id, y0),
        onPanResponderMove: (_event, { dy, moveY }) =>
          onMove(track.id, { distance: dy, pageY: moveY }),
        onPanResponderRelease: () => onEnd(track.id),
        onPanResponderTerminate: () => onEnd(track.id),
      }),
    [onEnd, onMove, onStart, track.id],
  );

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
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'decrement') onAccessibleMove(track.id, -1);
        else if (actionName === 'increment') onAccessibleMove(track.id, 1);
      }}
      style={styles.dragHandle}
    >
      <Glyph name="drag-indicator" size={22} color={isDragging ? 'selected' : 'textSecondary'} />
    </View>
  );
}

type QueueTrackRowProps = {
  readonly track: Track;
  readonly onSelect: (track: Track) => void;
  readonly onRemove?: (track: Track) => void;
  readonly dragHandlers?: QueueDragHandlers;
  readonly isDragging: boolean;
  readonly dragOffsetY: number;
};

export const QueueTrackRow: NamedExoticComponent<QueueTrackRowProps> = memo(function QueueTrackRow({
  track,
  onSelect,
  onRemove,
  dragHandlers,
  isDragging,
  dragOffsetY,
}: QueueTrackRowProps): ReactElement {
  const theme = useTheme();
  return (
    <View
      testID={`queue-track-row-${track.id}`}
      style={[
        styles.row,
        isDragging && {
          transform: [{ translateY: dragOffsetY }, { rotate: LIFTED_TILT }],
        },
      ]}
    >
      {isDragging ? (
        <View style={[styles.lifted, { boxShadow: `0px 12px 30px ${theme.shadow}` }]}>
          <Surface material="raised" style={styles.liftedSurface} />
        </View>
      ) : null}
      {dragHandlers ? (
        <QueueDragHandle track={track} handlers={dragHandlers} isDragging={isDragging} />
      ) : (
        <View style={styles.noHandle} />
      )}
      <PressScale
        accessibilityLabel={`Play ${track.title}`}
        onPress={() => onSelect(track)}
        style={styles.song}
      >
        <QueueSong track={track} coverSize={46} />
      </PressScale>
      {onRemove ? (
        <IconButton
          glyph="close"
          label={`Remove ${track.title} from Up Next`}
          glyphSize={21}
          color="textSecondary"
          onPress={() => onRemove(track)}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  // Lines the handle's dots and the cross up with the page margins on each side.
  row: {
    height: QUEUE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  lifted: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 8,
    right: 8,
    borderRadius: 20,
  },
  liftedSurface: {
    flex: 1,
    borderRadius: 20,
  },
  dragHandle: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noHandle: {
    width: 16,
  },
  song: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
});
