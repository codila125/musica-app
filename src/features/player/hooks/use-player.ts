import { useCallback, useEffect, useRef, useState } from 'react';

import type { Track } from '@/shared/types/track';
import {
  loadShuffleState,
  type PlaybackPreferenceScope,
  saveShuffleState,
} from '../playback-preferences.store';
import {
  type PlayerSourceKey,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '../player-provider';

export type Player = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly queueTracks: readonly Track[];
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly isShuffled: boolean;
  readonly seekTo: (seconds: number) => void;
  readonly toggleCurrentTrack: () => void;
  readonly toggleShuffle: () => void;
  readonly toggleTrack: (track: Track) => void;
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
  isFocused = true,
): PlayerControls {
  const sharedPlayer = useSharedPlayerControls();
  const [isShuffled, setIsShuffled] = useState(false);
  const preferenceScope: PlaybackPreferenceScope = sourceKey === 'offline' ? 'offline' : 'online';
  const shufflePreferenceLoadedRef = useRef(false);
  const sourceKeyRef = useRef(sourceKey);
  const isFocusedRef = useRef(isFocused);

  useEffect(() => {
    shufflePreferenceLoadedRef.current = false;
    setIsShuffled(false);
    let active = true;
    void loadShuffleState(preferenceScope)
      .then((savedIsShuffled) => {
        if (active) {
          setIsShuffled(savedIsShuffled);
          shufflePreferenceLoadedRef.current = true;
        }
      })
      .catch((error: unknown) => {
        if (active) shufflePreferenceLoadedRef.current = true;
        console.warn(`Failed to load ${preferenceScope} shuffle preference`, error);
      });
    return () => {
      active = false;
    };
  }, [preferenceScope]);

  useEffect(() => {
    sharedPlayer.registerQueue(sourceKey, tracks, isShuffled);
  }, [isShuffled, sharedPlayer.registerQueue, sourceKey, tracks]);

  useEffect(() => {
    if (isFocusedRef.current && !isFocused) sharedPlayer.releaseQueue(sourceKey);
    isFocusedRef.current = isFocused;
  }, [isFocused, sharedPlayer.releaseQueue, sourceKey]);

  useEffect(() => {
    return () => sharedPlayer.releaseQueue(sourceKey);
  }, [sharedPlayer.releaseQueue, sourceKey]);

  useEffect(() => {
    if (isFocused) sharedPlayer.activateQueue(sourceKey);
  }, [isFocused, sharedPlayer.activateQueue, sourceKey]);

  useEffect(() => {
    if (sourceKeyRef.current === sourceKey) return;
    sourceKeyRef.current = sourceKey;
    if (isFocused) sharedPlayer.changeSource(sourceKey);
  }, [isFocused, sharedPlayer.changeSource, sourceKey]);

  const toggleTrack = useCallback(
    (track: Track): void => {
      sharedPlayer.toggleTrack(track, sourceKey);
    },
    [sharedPlayer.toggleTrack, sourceKey],
  );
  const playTrackNext = useCallback(
    (track: Track): void => {
      sharedPlayer.playTrackNext(track, sourceKey);
    },
    [sharedPlayer.playTrackNext, sourceKey],
  );
  const removeQueueTrack = useCallback(
    (track: Track): void => {
      sharedPlayer.removeQueueTrack(track, sourceKey);
    },
    [sharedPlayer.removeQueueTrack, sourceKey],
  );
  const reorderQueueTrack = useCallback(
    (track: Track, targetIndex: number): void => {
      sharedPlayer.reorderQueueTrack(track, targetIndex, sourceKey);
    },
    [sharedPlayer.reorderQueueTrack, sourceKey],
  );
  const toggleShuffle = useCallback((): void => {
    const nextIsShuffled = !isShuffled;
    setIsShuffled(nextIsShuffled);
    if (!shufflePreferenceLoadedRef.current) return;
    void saveShuffleState(preferenceScope, nextIsShuffled).catch((error: unknown) => {
      console.warn(`Failed to save ${preferenceScope} shuffle preference`, error);
    });
  }, [isShuffled, preferenceScope]);
  const playNext = useCallback((): void => {
    sharedPlayer.playNext(sourceKey);
  }, [sharedPlayer.playNext, sourceKey]);
  const playPrevious = useCallback((): void => {
    sharedPlayer.playPrevious(sourceKey);
  }, [sharedPlayer.playPrevious, sourceKey]);

  return {
    currentTrack: sharedPlayer.currentTrack,
    isPlaying: sharedPlayer.isPlaying,
    queueTracks: sharedPlayer.queueTracks,
    hasNext: sharedPlayer.hasNext,
    hasPrevious: sharedPlayer.hasPrevious,
    isShuffled,
    seekTo: sharedPlayer.seekTo,
    toggleCurrentTrack: sharedPlayer.toggleCurrentTrack,
    toggleShuffle,
    toggleTrack,
    playTrackNext,
    removeQueueTrack,
    reorderQueueTrack,
    playNext,
    playPrevious,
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
  const controls = usePlayerControls(tracks, sourceKey, isFocused);
  const progress = usePlayerProgress();

  return { ...controls, ...progress };
}
