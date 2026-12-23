import { useCallback, useEffect, useRef } from 'react';

import { playbackScopeOf } from '@/features/player/playback-preferences.store';
import type { PlaybackMode } from '@/features/player/player.service';
import {
  type PlayerSourceKey,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '@/features/player/player-provider';
import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Track } from '@/shared/types/track';

import { NO_SUPPLY, type QueueSupply } from './use-queue-supply';

/** What a screen says about the list it plays from. */
export type PageQueue = {
  readonly isFocused?: boolean;
  /** Mixed by the Shuffle button. */
  readonly isRandom?: boolean;
  /** What a search found, or a list that is still loading. */
  readonly isPassing?: boolean;
  /** Whether more songs can be loaded than the list holds. */
  readonly hasMore?: boolean;
  /** Keep it the same between renders. */
  readonly supply?: QueueSupply;
};

export type Player = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly isBuffering: boolean;
  readonly playbackFailure: PlaybackFailure | null;
  readonly queueTracks: readonly Track[];
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly playbackMode: PlaybackMode;
  readonly seekTo: (seconds: number) => void;
  readonly toggleCurrentTrack: () => void;
  readonly cyclePlaybackMode: () => void;
  readonly toggleTrack: (track: Track) => void;
  readonly selectQueueTrack: (track: Track) => void;
  readonly playTrackNext: (track: Track) => void;
  readonly removeQueueTrack: (track: Track) => void;
  readonly reorderQueueTrack: (track: Track, targetIndex: number) => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
};

export type PlayerControls = Omit<Player, 'currentTime' | 'duration'>;
export type PlayerProgress = Pick<Player, 'currentTime' | 'duration'>;

/** `tracks` is the visible list; playback follows it unless shuffle is on. */
export function usePlayerControls(
  tracks: readonly Track[],
  sourceKey: PlayerSourceKey = null,
  {
    isFocused = true,
    isRandom = false,
    isPassing = false,
    hasMore = false,
    supply = NO_SUPPLY,
  }: PageQueue = {},
): PlayerControls {
  const player = useSharedPlayerControls();
  const listMode = player.playbackModes[playbackScopeOf(sourceKey)];
  const sourceKeyRef = useRef(sourceKey);
  const isFocusedRef = useRef(isFocused);

  useEffect(() => {
    player.supplyQueue(sourceKey, supply);
  }, [player.supplyQueue, sourceKey, supply]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: losing focus releases an idle queue, so refocus re-registers it
  useEffect(() => {
    player.registerQueue(sourceKey, {
      tracks,
      playbackMode: listMode,
      isRandom,
      isPassing,
      hasMore,
    });
  }, [hasMore, isFocused, isPassing, isRandom, listMode, player.registerQueue, sourceKey, tracks]);

  useEffect(() => {
    if (isFocusedRef.current && !isFocused) player.releaseQueue(sourceKey);
    isFocusedRef.current = isFocused;
  }, [isFocused, player.releaseQueue, sourceKey]);

  useEffect(() => {
    return () => player.releaseQueue(sourceKey);
  }, [player.releaseQueue, sourceKey]);

  useEffect(() => {
    if (isFocused) player.activateQueue(sourceKey);
  }, [isFocused, player.activateQueue, sourceKey]);

  useEffect(() => {
    if (sourceKeyRef.current === sourceKey) return;
    sourceKeyRef.current = sourceKey;
    if (isFocused) player.changeSource(sourceKey);
  }, [isFocused, player.changeSource, sourceKey]);

  const toggleTrack = useCallback(
    (track: Track): void => player.toggleTrack(track, sourceKey),
    [player.toggleTrack, sourceKey],
  );

  return {
    currentTrack: player.currentTrack,
    isPlaying: player.isPlaying,
    isBuffering: player.isBuffering,
    playbackFailure: player.playbackFailure,
    queueTracks: player.queueTracks,
    hasNext: player.hasNext,
    hasPrevious: player.hasPrevious,
    playbackMode: player.playbackMode,
    seekTo: player.seekTo,
    toggleCurrentTrack: player.toggleCurrentTrack,
    cyclePlaybackMode: player.cyclePlaybackMode,
    toggleTrack,
    selectQueueTrack: player.selectQueueTrack,
    playTrackNext: player.playTrackNext,
    removeQueueTrack: player.removeQueueTrack,
    reorderQueueTrack: player.reorderQueueTrack,
    playNext: player.playNext,
    playPrevious: player.playPrevious,
  };
}

export function usePlayerProgress(): PlayerProgress {
  return useSharedPlayerProgress();
}

export function usePlayer(
  tracks: readonly Track[],
  sourceKey: PlayerSourceKey = null,
  isFocused = true,
): Player {
  const controls = usePlayerControls(tracks, sourceKey, { isFocused });
  const progress = usePlayerProgress();

  return { ...controls, ...progress };
}
