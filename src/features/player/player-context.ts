import { type Context, createContext, useContext } from 'react';
import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Track } from '@/shared/types/track';
import type { PlayerSourceKey } from './hooks/use-queue-registry';
import type { PlaybackMode } from './player.service';

type SharedPlayer = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly isBuffering: boolean;
  /** Why the current track stopped; playing it again retries it. */
  readonly playbackFailure: PlaybackFailure | null;
  readonly currentTime: number;
  readonly duration: number;
  readonly queueTracks: readonly Track[];
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly registerQueue: (
    sourceKey: PlayerSourceKey,
    tracks: readonly Track[],
    playbackMode: PlaybackMode,
  ) => void;
  readonly releaseQueue: (sourceKey: PlayerSourceKey) => void;
  readonly activateQueue: (sourceKey: PlayerSourceKey) => void;
  readonly changeSource: (sourceKey: PlayerSourceKey) => void;
  readonly seekTo: (seconds: number) => void;
  readonly toggleCurrentTrack: () => void;
  readonly toggleTrack: (track: Track, sourceKey: PlayerSourceKey) => void;
  readonly playTrackNext: (track: Track, sourceKey: PlayerSourceKey) => void;
  readonly removeQueueTrack: (track: Track, sourceKey: PlayerSourceKey) => void;
  readonly reorderQueueTrack: (
    track: Track,
    targetIndex: number,
    sourceKey: PlayerSourceKey,
  ) => void;
  readonly playNext: (sourceKey: PlayerSourceKey) => void;
  readonly playPrevious: (sourceKey: PlayerSourceKey) => void;
};

export type PlayerControls = Omit<SharedPlayer, 'currentTime' | 'duration'>;
export type PlayerProgress = Pick<SharedPlayer, 'currentTime' | 'duration'>;

export const PlayerContext: Context<PlayerControls | null> = createContext<PlayerControls | null>(
  null,
);
export const PlayerProgressContext: Context<PlayerProgress | null> =
  createContext<PlayerProgress | null>(null);

export function useSharedPlayerControls(): PlayerControls {
  const context = useContext(PlayerContext);
  if (context === null) {
    throw new Error('usePlayer must be used inside PlayerProvider');
  }
  return context;
}

export function useSharedPlayerProgress(): PlayerProgress {
  const context = useContext(PlayerProgressContext);
  if (context === null) {
    throw new Error('usePlayerProgress must be used inside PlayerProvider');
  }
  return context;
}
