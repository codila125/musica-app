import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePlayerProgress } from '@/features/player/hooks/use-player';
import { useTheme } from '@/shared/hooks/use-theme';

import { ringTurnsFor } from './progress-ring';
import { playedShare } from './seek-curve';

export const RING_SIZE = 52;
const RING_WIDTH = 3;

/** How much of the song has played, as a ring around the mini player's cover. */
export function ProgressRing(): ReactElement {
  const theme = useTheme();
  const { currentTime, duration } = usePlayerProgress();
  const turns = ringTurnsFor(playedShare(currentTime, duration));
  return (
    <View pointerEvents="none" testID="mini-progress" style={StyleSheet.absoluteFill}>
      <View style={[styles.ring, { borderColor: theme.track }]} />
      <HalfRing side="right" turn={turns.right} color={theme.liked} />
      <HalfRing side="left" turn={turns.left} color={theme.liked} />
    </View>
  );
}

type HalfRingProps = {
  readonly side: 'left' | 'right';
  readonly turn: number;
  readonly color: string;
};

/** Shows one side of the ring only, through which the opposite half turns into view. */
function HalfRing({ side, turn, color }: HalfRingProps): ReactElement {
  const isRight = side === 'right';
  return (
    <View style={[styles.half, isRight ? styles.right : styles.left]}>
      <View
        style={[
          styles.turner,
          isRight ? styles.fromMiddle : styles.fromEdge,
          { transform: [{ rotate: `${turn}deg` }] },
        ]}
      >
        <View style={[styles.half, isRight ? styles.left : styles.right]}>
          <View
            style={[
              styles.ring,
              isRight ? styles.fromEdge : styles.fromMiddle,
              { borderColor: color },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderWidth: RING_WIDTH,
    borderRadius: RING_SIZE / 2,
  },
  half: {
    position: 'absolute',
    top: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: 'hidden',
  },
  left: {
    left: 0,
  },
  right: {
    left: RING_SIZE / 2,
  },
  turner: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
  },
  fromEdge: {
    left: 0,
  },
  fromMiddle: {
    left: -RING_SIZE / 2,
  },
});
