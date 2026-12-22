import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadPlaybackMode,
  type PlaybackPreferenceScope,
  savePlaybackMode,
} from '@/features/player/playback-preferences.store';
import { cyclePlaybackMode, type PlaybackMode } from '@/features/player/player.service';
import {
  type PlayerSourceKey,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '@/features/player/player-provider';
import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Track } from '@/shared/types/track';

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
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('normal');
  const preferenceScope: PlaybackPreferenceScope = sourceKey === 'offline' ? 'offline' : 'online';
  const hasUserSelectedModeRef = useRef(false);
  const sourceKeyRef = useRef(sourceKey);
  const isFocusedRef = useRef(isFocused);

  useEffect(() => {
    hasUserSelectedModeRef.current = false;
    setPlaybackMode('normal');
    let active = true;
    void loadPlaybackMode(preferenceScope)
      .then((savedPlaybackMode) => {
        if (active && !hasUserSelectedModeRef.current) {
          setPlaybackMode(savedPlaybackMode);
        }
      })
      .catch((error: unknown) => {
        console.warn(`Failed to load ${preferenceScope} playback mode preference`, error);
      });
    return () => {
      active = false;
    };
  }, [preferenceScope]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: losing focus releases an idle queue, so refocus re-registers it
  useEffect(() => {
    sharedPlayer.registerQueue(sourceKey, tracks, playbackMode);
  }, [isFocused, playbackMode, sharedPlayer.registerQueue, sourceKey, tracks]);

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
  const cycleMode = useCallback((): void => {
    const nextMode = cyclePlaybackMode(playbackMode);
    hasUserSelectedModeRef.current = true;
    setPlaybackMode(nextMode);
    void savePlaybackMode(preferenceScope, nextMode).catch((error: unknown) => {
      console.warn(`Failed to save ${preferenceScope} playback mode preference`, error);
    });
  }, [playbackMode, preferenceScope]);
  const playNext = useCallback((): void => {
    sharedPlayer.playNext(sourceKey);
  }, [sharedPlayer.playNext, sourceKey]);
  const playPrevious = useCallback((): void => {
    sharedPlayer.playPrevious(sourceKey);
  }, [sharedPlayer.playPrevious, sourceKey]);

  return {
    currentTrack: sharedPlayer.currentTrack,
    isPlaying: sharedPlayer.isPlaying,
    isBuffering: sharedPlayer.isBuffering,
    playbackFailure: sharedPlayer.playbackFailure,
    queueTracks: sharedPlayer.queueTracks,
    hasNext: sharedPlayer.hasNext,
    hasPrevious: sharedPlayer.hasPrevious,
    playbackMode,
    seekTo: sharedPlayer.seekTo,
    toggleCurrentTrack: sharedPlayer.toggleCurrentTrack,
    cyclePlaybackMode: cycleMode,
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
