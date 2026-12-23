import { useCallback, useRef } from 'react';

import type { Track } from '@/shared/types/track';

import type { PlayerControls } from './use-player';

/** Plays a pressed row in the listed order. Pressing the playing row only pauses it. */
export function useRowPress(
  { currentTrack, toggleTrack }: Pick<PlayerControls, 'currentTrack' | 'toggleTrack'>,
  leaveShuffle: () => void,
): (track: Track) => void {
  // Read when pressed, so the rows do not render again with every song.
  const currentTrackIdRef = useRef<string | null>(null);
  currentTrackIdRef.current = currentTrack?.id ?? null;

  return useCallback(
    (track: Track): void => {
      if (track.id !== currentTrackIdRef.current) leaveShuffle();
      toggleTrack(track);
    },
    [leaveShuffle, toggleTrack],
  );
}
