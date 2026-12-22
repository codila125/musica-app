import { useEffect, useRef, useState } from 'react';
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type AccessibilityValue,
  type GestureResponderEvent,
  type GestureResponderHandlers,
  PanResponder,
} from 'react-native';
import { type SharedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { usePlayerProgress } from '@/features/player/hooks/use-player';
import { arrive } from '@/shared/motion/motion';
import { formatDuration } from '@/shared/utils/format-duration';

import { playedShare, steppedTime } from './seek-curve';
import { useLatest } from './use-latest';

const STEP_SECONDS = 10;
const JUMP_MS = 180;

export type SeekProps = {
  readonly trackId: string;
  readonly onSeek: (seconds: number) => void;
};

type SeekInput = SeekProps & {
  /** The share of the song under a touch at this distance from the window's left edge. */
  readonly shareAt: (pageX: number) => number;
  /** Whether a touch is close enough to count; every touch does unless given. */
  readonly isTouched?: (event: GestureResponderEvent) => boolean;
};

type Seek = {
  /** Where the playhead is, from 0 to 1. Changes without rendering. */
  readonly share: SharedValue<number>;
  /** 1 while the playhead is held. */
  readonly held: SharedValue<number>;
  readonly shownSeconds: number;
  readonly duration: number;
  readonly targetProps: GestureResponderHandlers & {
    readonly accessible: true;
    readonly accessibilityRole: 'adjustable';
    readonly accessibilityLabel: string;
    readonly accessibilityValue: AccessibilityValue;
    readonly accessibilityActions: readonly AccessibilityActionInfo[];
    readonly onAccessibilityAction: (event: AccessibilityActionEvent) => void;
  };
};

/** Follows playback, and lets the listener drag or tap to another place in the song. */
export function useSeek({ trackId, onSeek, shareAt, isTouched }: SeekInput): Seek {
  const { currentTime, duration } = usePlayerProgress();
  const share = useSharedValue(playedShare(currentTime, duration));
  const held = useSharedValue(0);
  /** The song whose playhead is being dragged. */
  const heldTrackIdRef = useRef<string | null>(null);
  /** Whole seconds, so a drag only renders when the time shown changes. */
  const [sought, setSought] = useState<{ trackId: string; seconds: number } | null>(null);
  const soughtSeconds = sought?.trackId === trackId ? sought.seconds : null;
  const latest = useLatest({ duration, onSeek, shareAt, isTouched, trackId });

  // Runs when playback reports a new place, so a released playhead stays put until then.
  useEffect(() => {
    if (heldTrackIdRef.current === trackId) return;
    share.set(playedShare(currentTime, duration));
    setSought(null);
  }, [currentTime, duration, share, trackId]);

  const [pan] = useState(() => {
    const seekTowards = (pageX: number): number => {
      const { shareAt: readShare, duration: length, trackId: id } = latest.current;
      const nextShare = readShare(pageX);
      setSought({ trackId: id, seconds: Math.round(nextShare * length) });
      return nextShare;
    };
    let lastShare = 0;
    const release = (): void => {
      const { duration: length, onSeek: seek, trackId: id } = latest.current;
      const isSameTrack = heldTrackIdRef.current === id;
      heldTrackIdRef.current = null;
      held.set(withTiming(0, arrive(JUMP_MS)));
      if (isSameTrack) seek(lastShare * length);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: (event) =>
        latest.current.duration > 0 && (latest.current.isTouched?.(event) ?? true),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_event, gesture) => {
        heldTrackIdRef.current = latest.current.trackId;
        held.set(withTiming(1, arrive(JUMP_MS)));
        lastShare = seekTowards(gesture.x0);
        share.set(withTiming(lastShare, arrive(JUMP_MS)));
      },
      onPanResponderMove: (_event, gesture) => {
        lastShare = seekTowards(gesture.moveX);
        share.set(lastShare);
      },
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    });
  });

  const shownSeconds = soughtSeconds ?? currentTime;
  const handleAccessibilityAction = ({ nativeEvent }: AccessibilityActionEvent): void => {
    const direction = { increment: 1, decrement: -1 }[nativeEvent.actionName];
    if (direction === undefined || duration <= 0) return;
    onSeek(steppedTime({ currentTime, duration, step: direction * STEP_SECONDS }));
  };

  return {
    share,
    held,
    shownSeconds,
    duration,
    targetProps: {
      ...pan.panHandlers,
      accessible: true,
      accessibilityRole: 'adjustable',
      accessibilityLabel: 'Playback position',
      accessibilityValue: {
        text: `${formatDuration(shownSeconds * 1000)} of ${formatDuration(duration * 1000)}`,
      },
      accessibilityActions: [
        { name: 'increment', label: 'Forward 10 seconds' },
        { name: 'decrement', label: 'Back 10 seconds' },
      ],
      onAccessibilityAction: handleAccessibilityAction,
    },
  };
}
