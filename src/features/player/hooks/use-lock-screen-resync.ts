import { useEffect, useRef } from 'react';

export type LockScreenResyncOptions = {
  readonly refreshLockScreen: () => void;
  readonly currentTrackId: string | null;
  readonly isPlaying: boolean;
  /** Seconds. */
  readonly currentTime: number;
  readonly isRepeatingCurrent: boolean;
};

/**
 * The media session hears only metadata events, and its periodic position update stops after a
 * pause, so a native auto-advance or repeat wrap leaves the shade and lock screen on a stale
 * position. Refresh it on those changes while playing (ADR-9).
 */
export function useLockScreenResync({
  refreshLockScreen,
  currentTrackId,
  isPlaying,
  currentTime,
  isRepeatingCurrent,
}: LockScreenResyncOptions): void {
  const previousRef = useRef({ trackId: currentTrackId, time: currentTime });

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { trackId: currentTrackId, time: currentTime };
    if (!isPlaying) return;

    const hasChangedTrack = previous.trackId !== currentTrackId;
    const hasWrapped = isRepeatingCurrent && previous.time > 1 && currentTime + 1 < previous.time;
    if (hasChangedTrack || hasWrapped) refreshLockScreen();
  }, [currentTime, currentTrackId, isPlaying, isRepeatingCurrent, refreshLockScreen]);
}
