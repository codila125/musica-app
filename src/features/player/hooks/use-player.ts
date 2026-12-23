import { useCallback, useEffect, useRef } from 'react';

import { playbackScopeOf } from '@/features/player/playback-preferences.store';
import type {
  PlayerProgress,
  PlayerControls as SharedControls,
} from '@/features/player/player-context';
import {
  type PlayerSourceKey,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '@/features/player/player-provider';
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

/** What only the player's own hooks use. */
type Registration =
  | 'registerQueue'
  | 'releaseQueue'
  | 'supplyQueue'
  | 'activateQueue'
  | 'playbackModes'
  | 'changeSource';

export type PlayerControls = Omit<SharedControls, Registration | 'toggleTrack'> & {
  /** Plays a song of this screen's list, or pauses it when it plays already. */
  readonly toggleTrack: (track: Track) => void;
};
export type Player = PlayerControls & PlayerProgress;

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
  const {
    registerQueue,
    releaseQueue,
    supplyQueue,
    activateQueue,
    playbackModes,
    changeSource,
    toggleTrack: toggleSharedTrack,
    ...controls
  } = useSharedPlayerControls();
  const listMode = playbackModes[playbackScopeOf(sourceKey)];
  const sourceKeyRef = useRef(sourceKey);
  const isFocusedRef = useRef(isFocused);

  useEffect(() => {
    supplyQueue(sourceKey, supply);
  }, [supplyQueue, sourceKey, supply]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: losing focus releases an idle queue, so refocus re-registers it
  useEffect(() => {
    registerQueue(sourceKey, {
      tracks,
      playbackMode: listMode,
      isRandom,
      isPassing,
      hasMore,
    });
  }, [hasMore, isFocused, isPassing, isRandom, listMode, registerQueue, sourceKey, tracks]);

  useEffect(() => {
    if (isFocusedRef.current && !isFocused) releaseQueue(sourceKey);
    isFocusedRef.current = isFocused;
  }, [isFocused, releaseQueue, sourceKey]);

  useEffect(() => {
    return () => releaseQueue(sourceKey);
  }, [releaseQueue, sourceKey]);

  useEffect(() => {
    if (isFocused) activateQueue(sourceKey);
  }, [isFocused, activateQueue, sourceKey]);

  useEffect(() => {
    if (sourceKeyRef.current === sourceKey) return;
    sourceKeyRef.current = sourceKey;
    if (isFocused) changeSource(sourceKey);
  }, [isFocused, changeSource, sourceKey]);

  const toggleTrack = useCallback(
    (track: Track): void => toggleSharedTrack(track, sourceKey),
    [toggleSharedTrack, sourceKey],
  );

  return { ...controls, toggleTrack };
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
