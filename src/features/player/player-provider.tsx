import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import {
  createContext,
  type PropsWithChildren,
  type ReactElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { cachedUri, markCachedTrackActive } from '@/lib/track-cache';
import { createTrackPrefetcher } from '@/lib/track-prefetch';
import { usePrefetchNetwork } from '@/lib/use-prefetch-network';
import type { Track } from '@/shared/types/track';
import { advanceFinishedTrack, nextPlaybackAction, type PlaybackMode } from './player.service';
import { tracksToPrefetch } from './prefetch.service';
import {
  getPrefetchEnabled,
  loadPrefetchEnabled,
  subscribeToPrefetchPreference,
} from './prefetch-preferences';
import {
  continueQueue,
  moveTrackNext,
  moveUpcomingTrack,
  nextRoundTracks,
  removeUpcomingTrack,
  stepQueue,
} from './queue.service';
import { shuffleTracks } from './shuffle.service';

/** How many tracks ahead of the current one are downloaded in the background. */
const PREFETCH_COUNT = 1;
const EMPTY_TRACKS: readonly Track[] = [];

export type PlayerSourceKey = string | null;

type QueueState = {
  readonly tracks: readonly Track[];
  readonly playbackMode: PlaybackMode;
  readonly playbackTracks: readonly Track[];
};

type SharedPlayer = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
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

type PlayerControls = Omit<SharedPlayer, 'currentTime' | 'duration'>;
type PlayerProgress = Pick<SharedPlayer, 'currentTime' | 'duration'>;

const PlayerContext = createContext<PlayerControls | null>(null);
const PlayerProgressContext = createContext<PlayerProgress | null>(null);

function tracksMatch(left: readonly Track[], right: readonly Track[]): boolean {
  if (left.length !== right.length) return false;

  return left.every((leftTrack, index) => {
    const rightTrack = right[index];
    return (
      rightTrack !== undefined &&
      leftTrack.id === rightTrack.id &&
      leftTrack.uri === rightTrack.uri &&
      leftTrack.title === rightTrack.title &&
      leftTrack.durationMs === rightTrack.durationMs &&
      leftTrack.artworkUrl === rightTrack.artworkUrl &&
      leftTrack.lyrics === rightTrack.lyrics &&
      leftTrack.lyricsUri === rightTrack.lyricsUri &&
      leftTrack.format === rightTrack.format &&
      leftTrack.downloadedAt === rightTrack.downloadedAt
    );
  });
}

export function PlayerProvider({ children }: PropsWithChildren): ReactElement {
  const isPrefetchNetwork = usePrefetchNetwork();
  const isPrefetchEnabled = useSyncExternalStore(
    subscribeToPrefetchPreference,
    getPrefetchEnabled,
    getPrefetchEnabled,
  );
  useEffect(() => {
    void loadPrefetchEnabled().catch((error: unknown) =>
      console.warn('Failed to load prefetch preference', error),
    );
  }, []);
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const prefetcher = useMemo(() => createTrackPrefetcher(), []);
  const [queues, setQueues] = useState<ReadonlyMap<PlayerSourceKey, QueueState>>(() => new Map());
  const [activeSourceKey, setActiveSourceKey] = useState<PlayerSourceKey>(null);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const currentSourceKeyRef = useRef<PlayerSourceKey>(null);
  const advancedFromRef = useRef<string | null>(null);

  // Restart repeats on completion so seeking resets both playback time and the progress display.
  useEffect(() => {
    player.loop = false;
  }, [player]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error: unknown) => {
      console.warn('Failed to configure audio mode', error);
    });
  }, []);

  const registerQueue = useCallback(
    (sourceKey: PlayerSourceKey, tracks: readonly Track[], playbackMode: PlaybackMode): void => {
      setQueues((currentQueues) => {
        const currentQueue = currentQueues.get(sourceKey);
        if (
          currentQueue &&
          currentQueue.playbackMode === playbackMode &&
          tracksMatch(currentQueue.tracks, tracks)
        ) {
          return currentQueues;
        }

        const nextQueues = new Map(currentQueues);
        nextQueues.set(sourceKey, {
          tracks,
          playbackMode,
          playbackTracks: playbackMode === 'shuffle' ? shuffleTracks(tracks) : tracks,
        });
        return nextQueues;
      });
    },
    [],
  );

  const releaseQueue = useCallback((sourceKey: PlayerSourceKey): void => {
    if (currentSourceKeyRef.current === sourceKey) return;

    setQueues((currentQueues) => {
      if (!currentQueues.has(sourceKey)) return currentQueues;
      const nextQueues = new Map(currentQueues);
      nextQueues.delete(sourceKey);
      return nextQueues;
    });
  }, []);

  const activateQueue = useCallback((sourceKey: PlayerSourceKey): void => {
    setActiveSourceKey((currentSourceKey) =>
      currentSourceKey === sourceKey ? currentSourceKey : sourceKey,
    );
  }, []);

  const changeSource = useCallback(
    (sourceKey: PlayerSourceKey): void => {
      advancedFromRef.current = null;
      currentTrackRef.current = null;
      currentSourceKeyRef.current = null;
      setActiveSourceKey(sourceKey);
      setQueues((currentQueues) => {
        const nextQueue = currentQueues.get(sourceKey);
        if (currentQueues.size === (nextQueue ? 1 : 0)) return currentQueues;
        return nextQueue ? new Map([[sourceKey, nextQueue]]) : new Map();
      });
      setCurrentTrack(null);
      markCachedTrackActive(null);
      player.pause();
      player.setActiveForLockScreen(false);
    },
    [player],
  );

  const playTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      currentTrackRef.current = track;
      currentSourceKeyRef.current = sourceKey;
      setActiveSourceKey(sourceKey);
      setCurrentTrack(track);
      const localUri = cachedUri(track);
      markCachedTrackActive(localUri ? track : null);
      player.replace({ uri: localUri ?? track.uri });
      player.setActiveForLockScreen(
        true,
        {
          title: track.title,
          ...(track.artworkUrl ? { artworkUrl: track.artworkUrl } : {}),
        },
        { showNextTrack: true, showPreviousTrack: true },
      );
      player.play();
    },
    [player],
  );

  const replaceTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      advancedFromRef.current = null;
      playTrack(track, sourceKey);
    },
    [playTrack],
  );

  const updatePlaybackTracks = useCallback(
    (sourceKey: PlayerSourceKey, update: (queue: QueueState) => readonly Track[]): void => {
      setQueues((currentQueues) => {
        const queue = currentQueues.get(sourceKey);
        if (!queue) return currentQueues;

        const playbackTracks = update(queue);
        if (playbackTracks === queue.playbackTracks) return currentQueues;

        const nextQueues = new Map(currentQueues);
        nextQueues.set(sourceKey, { ...queue, playbackTracks });
        return nextQueues;
      });
    },
    [],
  );

  /** The playback queue of `sourceKey`, extended with a new round once the current track is its last. */
  const continuedQueue = useCallback(
    (sourceKey: PlayerSourceKey): readonly Track[] => {
      const queue = queues.get(sourceKey);
      const currentTrackId = currentTrackRef.current?.id;
      if (!queue || !currentTrackId) return queue?.playbackTracks ?? EMPTY_TRACKS;

      const playbackTracks = continueQueue(queue.playbackTracks, queue.tracks, currentTrackId);
      if (playbackTracks !== queue.playbackTracks) {
        updatePlaybackTracks(sourceKey, () => playbackTracks);
      }
      return playbackTracks;
    },
    [queues, updatePlaybackTracks],
  );

  const playStep = useCallback(
    (sourceKey: PlayerSourceKey, step: 1 | -1): void => {
      const queue =
        step === 1
          ? continuedQueue(sourceKey)
          : (queues.get(sourceKey)?.playbackTracks ?? EMPTY_TRACKS);
      setActiveSourceKey(sourceKey);
      const track = stepQueue(queue, currentTrackRef.current?.id ?? null, step);
      if (track) replaceTrack(track, sourceKey);
    },
    [continuedQueue, queues, replaceTrack],
  );

  useEffect(() => {
    const nextTrackSubscription = player.addListener('remoteNextTrack', () =>
      playStep(currentSourceKeyRef.current, 1),
    );
    const previousTrackSubscription = player.addListener('remotePreviousTrack', () =>
      playStep(currentSourceKeyRef.current, -1),
    );
    return () => {
      nextTrackSubscription.remove();
      previousTrackSubscription.remove();
    };
  }, [player, playStep]);

  const playTrackNext = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      const currentTrackId = currentTrackRef.current?.id;
      if (!currentTrackId || currentTrackId === track.id) return;

      updatePlaybackTracks(sourceKey, (queue) =>
        moveTrackNext(queue.playbackTracks, currentTrackId, track.id),
      );
    },
    [updatePlaybackTracks],
  );

  const removeQueueTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      const currentTrackId = currentTrackRef.current?.id;
      if (!currentTrackId) return;

      updatePlaybackTracks(sourceKey, (queue) =>
        removeUpcomingTrack(queue.playbackTracks, currentTrackId, track.id),
      );
    },
    [updatePlaybackTracks],
  );

  const reorderQueueTrack = useCallback(
    (track: Track, targetIndex: number, sourceKey: PlayerSourceKey): void => {
      const currentTrackId = currentTrackRef.current?.id;
      if (!currentTrackId) return;

      updatePlaybackTracks(sourceKey, (queue) =>
        moveUpcomingTrack(queue.playbackTracks, currentTrackId, track.id, targetIndex),
      );
    },
    [updatePlaybackTracks],
  );

  const seekTo = useCallback(
    (seconds: number): void => {
      void player.seekTo(seconds).catch((error: unknown) => {
        console.warn('Failed to seek audio', error);
      });
    },
    [player],
  );

  const toggleCurrentTrack = useCallback((): void => {
    const currentTrack = currentTrackRef.current;
    if (currentTrack === null) return;

    const action = nextPlaybackAction(
      { currentTrackId: currentTrack.id, isPlaying: status.playing },
      currentTrack.id,
    );
    if (action === 'pause') {
      player.pause();
      return;
    }

    markCachedTrackActive(cachedUri(currentTrack) ? currentTrack : null);
    advancedFromRef.current = null;
    player.play();
  }, [player, status.playing]);

  const toggleTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      setActiveSourceKey(sourceKey);
      if (currentTrackRef.current?.id === track.id && currentSourceKeyRef.current === sourceKey) {
        toggleCurrentTrack();
        return;
      }
      replaceTrack(track, sourceKey);
    },
    [replaceTrack, toggleCurrentTrack],
  );

  const activeQueueState = queues.get(activeSourceKey);
  const activeQueue = activeQueueState?.playbackTracks ?? EMPTY_TRACKS;
  const activePlaybackMode = activeQueueState?.playbackMode ?? 'normal';
  const activeSourceTracks = activeQueueState?.tracks ?? EMPTY_TRACKS;
  const currentTrackId = currentTrack?.id ?? null;
  const hasNext = useMemo(
    () =>
      stepQueue(activeQueue, currentTrackId, 1) !== null ||
      (currentTrackId !== null &&
        nextRoundTracks(activeQueue, activeSourceTracks, currentTrackId).length > 0),
    [activeQueue, activeSourceTracks, currentTrackId],
  );

  useEffect(() => {
    if (!status.didJustFinish) {
      advancedFromRef.current = null;
      return;
    }
    if (activePlaybackMode === 'repeat') {
      // ponytail: JS restart may add a boundary gap; use native looping if progress can stay in sync.
      if (currentTrackId === null || advancedFromRef.current === currentTrackId) return;
      advancedFromRef.current = currentTrackId;
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch((error: unknown) => {
          console.warn('Failed to repeat current track', error);
        });
      return;
    }

    const transition = advanceFinishedTrack(
      continuedQueue(activeSourceKey),
      currentTrackId,
      advancedFromRef.current,
    );
    advancedFromRef.current = transition.guardTrackId;
    if (transition.nextTrack) playTrack(transition.nextTrack, activeSourceKey);
  }, [
    activePlaybackMode,
    activeSourceKey,
    continuedQueue,
    currentTrackId,
    playTrack,
    player,
    status.didJustFinish,
  ]);

  useEffect(() => {
    const ahead = currentTrack
      ? tracksToPrefetch(activeQueue, currentTrack.id, {
          count: PREFETCH_COUNT,
          playbackMode: activePlaybackMode,
          isAllowed: isPrefetchEnabled && isPrefetchNetwork,
        })
      : EMPTY_TRACKS;
    prefetcher.update(currentTrack, ahead);
  }, [
    activePlaybackMode,
    activeQueue,
    currentTrack,
    isPrefetchEnabled,
    isPrefetchNetwork,
    prefetcher,
  ]);

  useEffect(() => () => prefetcher.stop(), [prefetcher]);

  const controls = useMemo<PlayerControls>(
    () => ({
      currentTrack,
      isPlaying: status.playing,
      queueTracks: activeQueue,
      hasNext,
      hasPrevious: stepQueue(activeQueue, currentTrack?.id ?? null, -1) !== null,
      registerQueue,
      releaseQueue,
      activateQueue,
      changeSource,
      seekTo,
      toggleCurrentTrack,
      toggleTrack,
      playTrackNext,
      removeQueueTrack,
      reorderQueueTrack,
      playNext: (sourceKey) => playStep(sourceKey, 1),
      playPrevious: (sourceKey) => playStep(sourceKey, -1),
    }),
    [
      currentTrack,
      status.playing,
      activeQueue,
      hasNext,
      registerQueue,
      releaseQueue,
      activateQueue,
      changeSource,
      seekTo,
      toggleCurrentTrack,
      toggleTrack,
      playTrackNext,
      removeQueueTrack,
      reorderQueueTrack,
      playStep,
    ],
  );

  const progress = useMemo<PlayerProgress>(
    () => ({
      currentTime: status.currentTime ?? 0,
      duration: status.duration > 0 ? status.duration : (currentTrack?.durationMs ?? 0) / 1000,
    }),
    [currentTrack, status.currentTime, status.duration],
  );

  return (
    <PlayerContext.Provider value={controls}>
      <PlayerProgressContext.Provider value={progress}>{children}</PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}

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
