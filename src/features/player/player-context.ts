import { type Context, createContext, useContext } from 'react';
import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Track } from '@/shared/types/track';
import type { PlaybackModes } from './hooks/use-playback-modes';
import type { PlayerSourceKey } from './hooks/use-queue-registry';
import type { QueueSupply } from './hooks/use-queue-supply';
import type { PlaybackMode } from './player.service';
import type { QueueList } from './queue-state.service';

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
  readonly registerQueue: (sourceKey: PlayerSourceKey, list: QueueList) => void;
  readonly releaseQueue: (sourceKey: PlayerSourceKey) => void;
  /** Tells where a screen's queue gets more songs from. */
  readonly supplyQueue: (sourceKey: PlayerSourceKey, supply: QueueSupply) => void;
  readonly activateQueue: (sourceKey: PlayerSourceKey) => void;
  readonly playbackModes: PlaybackModes;
  /** The mode of the queue that plays, or of the focused screen while nothing does. */
  readonly playbackMode: PlaybackMode;
  readonly cyclePlaybackMode: () => void;
  readonly changeSource: (sourceKey: PlayerSourceKey) => void;
  readonly seekTo: (seconds: number) => void;
  readonly toggleCurrentTrack: () => void;
  /** Plays a song from a screen's list, or pauses it when it plays already. */
  readonly toggleTrack: (track: Track, sourceKey: PlayerSourceKey) => void;
  /** Plays a song from the queue without changing the order. */
  readonly selectQueueTrack: (track: Track) => void;
  readonly playTrackNext: (track: Track) => void;
  readonly removeQueueTrack: (track: Track) => void;
  readonly reorderQueueTrack: (track: Track, targetIndex: number) => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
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
