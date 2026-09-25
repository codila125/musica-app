import type { Track } from '@/shared/types/track';

import { stepQueue } from './queue.service';

export type PlaybackMode = 'normal' | 'shuffle' | 'repeat';

const NEXT_PLAYBACK_MODE: Record<PlaybackMode, PlaybackMode> = {
  normal: 'shuffle',
  shuffle: 'repeat',
  repeat: 'normal',
};

type PlaybackState = {
  readonly currentTrackId: string | null;
  readonly isPlaying: boolean;
};

type PlaybackAction = 'play' | 'pause' | 'replace';

type FinishedTrackAdvance = {
  readonly nextTrack: Track | null;
  readonly guardTrackId: string | null;
};

export function cyclePlaybackMode(mode: PlaybackMode): PlaybackMode {
  return NEXT_PLAYBACK_MODE[mode];
}

/** What tapping `trackId` should do, given what is currently loaded. */
export function nextPlaybackAction(state: PlaybackState, trackId: string): PlaybackAction {
  if (state.currentTrackId !== trackId) return 'replace';
  return state.isPlaying ? 'pause' : 'play';
}

/**
 * Computes one finish transition and the id that suppresses duplicate status
 * notifications while the player loads the next track.
 */
export function advanceFinishedTrack(
  queue: readonly Track[],
  currentTrackId: string | null,
  advancedFromTrackId: string | null,
): FinishedTrackAdvance {
  if (currentTrackId === null || currentTrackId === advancedFromTrackId) {
    return { nextTrack: null, guardTrackId: advancedFromTrackId };
  }

  const nextTrack = stepQueue(queue, currentTrackId, 1);
  return { nextTrack, guardTrackId: nextTrack?.id ?? currentTrackId };
}
