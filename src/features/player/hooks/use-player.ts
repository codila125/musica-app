import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { cachedUri, cacheTrack, markCachedTrackActive, pruneCache } from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';

import { advanceFinishedTrack, nextPlaybackAction } from '../player.service';
import { tracksToPrefetch } from '../prefetch.service';
import {
  loadShuffleState,
  saveShuffleState,
  type PlaybackPreferenceScope,
} from '../playback-preferences.store';
import { stepQueue } from '../queue.service';
import { shuffleTracks } from '../shuffle.service';

/** How many tracks ahead of the current one are downloaded in the background. */
const PREFETCH_COUNT = 2;

type Player = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly isShuffled: boolean;
  readonly seekTo: (seconds: number) => void;
  readonly toggleShuffle: () => void;
  readonly toggleTrack: (track: Track) => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
};

/** `tracks` is the visible list; playback follows it unless shuffle is on. */
export function usePlayer(tracks: readonly Track[], sourceKey: string | null = null): Player {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isShuffled, setIsShuffled] = useState(false);
  const sourceKeyRef = useRef(sourceKey);
  const preferenceScope: PlaybackPreferenceScope = sourceKey === 'offline' ? 'offline' : 'online';
  const shufflePreferenceLoadedRef = useRef(false);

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

  // Everything downstream — stepping, prefetching — reads this order, so
  // shuffling reorders playback without touching the list on screen.
  const queue = useMemo(() => (isShuffled ? shuffleTracks(tracks) : tracks), [tracks, isShuffled]);
  // `didJustFinish` stays true until the next status update, so the id of the
  // track we already advanced from guards against advancing twice per finish.
  const advancedFromRef = useRef<string | null>(null);
  const sourceChanged = sourceKeyRef.current !== sourceKey;

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error: unknown) => {
      console.warn('Failed to configure audio mode', error);
    });
  }, []);

  const playTrack = useCallback(
    (track: Track): void => {
      setCurrentTrack(track);
      // Register controls before playback so Android can bind its media service.
      const localUri = cachedUri(track);
      markCachedTrackActive(localUri ? track : null);
      player.replace({ uri: localUri ?? track.uri });
      player.setActiveForLockScreen(
        true,
        {
          title: track.title,
          ...(track.artworkUrl ? { artworkUrl: track.artworkUrl } : {}),
        },
        { showSeekForward: true, showSeekBackward: true },
      );
      player.play();
    },
    [player],
  );

  const replaceTrack = useCallback(
    (track: Track): void => {
      advancedFromRef.current = null;
      playTrack(track);
    },
    [playTrack],
  );

  const playStep = useCallback(
    (step: 1 | -1): void => {
      const track = stepQueue(queue, currentTrack?.id ?? null, step);
      if (track) replaceTrack(track);
    },
    [currentTrack?.id, queue, replaceTrack],
  );

  useEffect(() => {
    if (!sourceChanged) return;
    sourceKeyRef.current = sourceKey;
    advancedFromRef.current = null;
    markCachedTrackActive(null);
    player.pause();
    player.setActiveForLockScreen(false);
    setCurrentTrack(null);
  }, [player, sourceChanged, sourceKey]);

  useEffect(() => {
    if (sourceChanged) return;
    if (!status.didJustFinish) {
      advancedFromRef.current = null;
      return;
    }

    const transition = advanceFinishedTrack(
      queue,
      currentTrack?.id ?? null,
      advancedFromRef.current,
    );
    advancedFromRef.current = transition.guardTrackId;
    if (transition.nextTrack) playTrack(transition.nextTrack);
  });

  const currentTrackId = currentTrack?.id ?? null;

  // Download the next tracks so skipping forward starts without a network
  // wait, and drop anything outside that window plus what is playing now.
  useEffect(() => {
    if (currentTrack === null) return;

    const ahead = tracksToPrefetch(queue, currentTrack.id, PREFETCH_COUNT);
    pruneCache([currentTrack, ...ahead]);

    for (const track of ahead) {
      void cacheTrack(track);
    }
  }, [queue, currentTrack]);

  const seekTo = useCallback(
    (seconds: number): void => {
      void player.seekTo(seconds).catch((error: unknown) => {
        console.warn('Failed to seek audio', error);
      });
    },
    [player],
  );

  const toggleTrack = useCallback(
    (track: Track): void => {
      const action = nextPlaybackAction(
        { currentTrackId: currentTrack?.id ?? null, isPlaying: status.playing },
        track.id,
      );

      if (action === 'pause') {
        player.pause();
        return;
      }
      if (action === 'play') {
        markCachedTrackActive(cachedUri(track) ? track : null);
        advancedFromRef.current = null;
        player.play();
        return;
      }

      replaceTrack(track);
    },
    [currentTrack?.id, player, replaceTrack, status.playing],
  );

  const toggleShuffle = useCallback((): void => {
    const nextIsShuffled = !isShuffled;
    setIsShuffled(nextIsShuffled);
    if (!shufflePreferenceLoadedRef.current) return;
    void saveShuffleState(preferenceScope, nextIsShuffled).catch((error: unknown) => {
      console.warn(`Failed to save ${preferenceScope} shuffle preference`, error);
    });
  }, [isShuffled, preferenceScope]);
  const playNext = useCallback(() => playStep(1), [playStep]);
  const playPrevious = useCallback(() => playStep(-1), [playStep]);

  return {
    currentTrack,
    isPlaying: status.playing,
    currentTime: status.currentTime ?? 0,
    duration: status.duration > 0 ? status.duration : (currentTrack?.durationMs ?? 0) / 1000,
    hasNext: stepQueue(queue, currentTrackId, 1) !== null,
    hasPrevious: stepQueue(queue, currentTrackId, -1) !== null,
    isShuffled,
    seekTo,
    toggleShuffle,
    toggleTrack,
    playNext,
    playPrevious,
  };
}
