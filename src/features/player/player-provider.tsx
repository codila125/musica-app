import {
  type PropsWithChildren,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { usePlayReporting } from '@/features/play-reporting/hooks/use-play-reporting';
import { reportPlay } from '@/features/play-reporting/play-report.service';
import { useSleepTimerEnforcement } from '@/features/sleep-timer/hooks/use-sleep-timer-enforcement';
import { useAudioPlaylistController } from '@/lib/audio-playlist';
import { cachedUri, markCachedTrackActive } from '@/lib/track-cache';
import { useWhileVisible } from '@/shared/hooks/use-while-visible';
import type { Track } from '@/shared/types/track';
import { useLockScreenResync } from './hooks/use-lock-screen-resync';
import { usePlaybackModes } from './hooks/use-playback-modes';
import { usePlaybackSession } from './hooks/use-playback-session';
import { usePlaybackVolume } from './hooks/use-playback-volume';
import { usePlayerPrefetch } from './hooks/use-player-prefetch';
import { usePlaylistWindow } from './hooks/use-playlist-window';
import { useQueueContinuation } from './hooks/use-queue-continuation';
import { type PlayerSourceKey, useQueueRegistry } from './hooks/use-queue-registry';
import { useQueueSupply } from './hooks/use-queue-supply';
import { playbackScopeOf } from './playback-preferences.store';
import {
  advanceFinishedTrack,
  nextPlaybackAction,
  cyclePlaybackMode as nextPlaybackMode,
} from './player.service';
import {
  PlayerContext,
  type PlayerControls,
  type PlayerProgress,
  PlayerProgressContext,
} from './player-context';
import { MAX_WINDOW_SIZE, type TrackNeighbours } from './playlist-window.service';
import {
  EMPTY_TRACKS,
  hasNextTrack,
  insertTrackNext,
  moveUpcomingTrack,
  removeUpcomingTrack,
  splitQueueAt,
  stepQueue,
} from './queue.service';
import { changeQueueMode, extendQueue, startQueue } from './queue-state.service';

export { useSharedPlayerControls, useSharedPlayerProgress } from './player-context';
export type { PlayerSourceKey };

type ChangeOrder = (order: readonly Track[]) => readonly Track[];

/** How many drawn songs are lined up at once. */
const DRAWN_AT_ONCE = 50;
/** A song this close to its end has played, in seconds. */
const END_MARGIN = 0.25;

export function PlayerProvider({ children }: PropsWithChildren): ReactElement {
  const { playlist, status } = useAudioPlaylistController();
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const currentSourceKeyRef = useRef<PlayerSourceKey>(null);
  const advancedFromRef = useRef<string | null>(null);
  const [activeSourceKey, setActiveSourceKey] = useState<PlayerSourceKey>(null);
  const { modes, setMode } = usePlaybackModes();
  const { queues, queuesRef, registerQueue, releaseQueue, keepOnlyQueue, changeQueue } =
    useQueueRegistry({ trackRef: currentTrackRef, sourceKeyRef: currentSourceKeyRef });

  const changeOrder = useCallback(
    (sourceKey: PlayerSourceKey, change: ChangeOrder): void =>
      changeQueue(sourceKey, (queue) => {
        const playbackTracks = change(queue.playbackTracks);
        return playbackTracks === queue.playbackTracks ? queue : { ...queue, playbackTracks };
      }),
    [changeQueue],
  );
  const commitOrder = useCallback(
    (sourceKey: PlayerSourceKey, order: readonly Track[]): void =>
      changeOrder(sourceKey, () => order),
    [changeOrder],
  );
  const { continuedQueue, drawUpcoming } = useQueueContinuation({
    queuesRef,
    currentTrackRef,
    commitOrder,
  });
  const addDrawnTracks = useCallback(
    (sourceKey: PlayerSourceKey, tracks: readonly Track[]): void =>
      changeQueue(sourceKey, (queue) => extendQueue(queue, tracks, DRAWN_AT_ONCE)),
    [changeQueue],
  );

  const setPlayingTrack = useCallback((track: Track, sourceKey: PlayerSourceKey): void => {
    currentTrackRef.current = track;
    currentSourceKeyRef.current = sourceKey;
    setActiveSourceKey(sourceKey);
    setCurrentTrack(track);
    markCachedTrackActive(cachedUri(track) ? track : null);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a changed queue has to reach the native player
  const neighbours = useCallback(
    (track: Track): TrackNeighbours => {
      const sourceKey = currentSourceKeyRef.current;
      return {
        before: splitQueueAt(
          queuesRef.current.get(sourceKey)?.playbackTracks ?? EMPTY_TRACKS,
          track.id,
        ).before,
        // Padded with the following rounds, so even a short queue fills the fixed timeline (ADR-10).
        after: drawUpcoming(sourceKey, track.id, MAX_WINDOW_SIZE - 1),
      };
    },
    [drawUpcoming, queues, queuesRef],
  );

  const onCurrentTrackChange = useCallback(
    (track: Track, step: 1 | -1): void => {
      // Stepping forward off the last track enters the new round, as in-app Next does.
      if (step === 1) continuedQueue(currentSourceKeyRef.current);
      setPlayingTrack(track, currentSourceKeyRef.current);
    },
    [continuedQueue, setPlayingTrack],
  );

  const { loadTrack, unload, isAtEnd } = usePlaylistWindow({
    playlist,
    currentTrack,
    neighbours,
    onCurrentTrackChange,
  });

  const changeSource = useCallback(
    (sourceKey: PlayerSourceKey): void => {
      advancedFromRef.current = null;
      currentTrackRef.current = null;
      currentSourceKeyRef.current = null;
      setActiveSourceKey(sourceKey);
      keepOnlyQueue(sourceKey);
      setCurrentTrack(null);
      markCachedTrackActive(null);
      unload();
    },
    [keepOnlyQueue, unload],
  );

  const playTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      setPlayingTrack(track, sourceKey);
      loadTrack(track, { autoplay: true });
    },
    [loadTrack, setPlayingTrack],
  );

  const replaceTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      advancedFromRef.current = null;
      playTrack(track, sourceKey);
    },
    [playTrack],
  );

  const playStep = useCallback(
    (step: 1 | -1): void => {
      const sourceKey = currentSourceKeyRef.current;
      const order =
        step === 1
          ? continuedQueue(sourceKey)
          : (queuesRef.current.get(sourceKey)?.playbackTracks ?? EMPTY_TRACKS);
      const track = stepQueue(order, currentTrackRef.current?.id ?? null, step);
      if (track) replaceTrack(track, sourceKey);
    },
    [continuedQueue, queuesRef, replaceTrack],
  );

  // Every edit goes to the queue that plays, whichever screen it is made on.
  const editOrder = useCallback(
    (change: (order: readonly Track[], currentTrackId: string) => readonly Track[]): void => {
      const currentTrackId = currentTrackRef.current?.id;
      if (!currentTrackId) return;
      changeOrder(currentSourceKeyRef.current, (order) => change(order, currentTrackId));
    },
    [changeOrder],
  );
  const playTrackNext = useCallback(
    (track: Track): void => editOrder((order, playing) => insertTrackNext(order, playing, track)),
    [editOrder],
  );
  const removeQueueTrack = useCallback(
    (track: Track): void =>
      editOrder((order, playing) => removeUpcomingTrack(order, playing, track.id)),
    [editOrder],
  );
  const reorderQueueTrack = useCallback(
    (track: Track, targetIndex: number): void =>
      editOrder((order, playing) =>
        moveUpcomingTrack(order, playing, { trackIdToMove: track.id, targetIndex }),
      ),
    [editOrder],
  );

  const seekTo = useCallback(
    (seconds: number): void => {
      void playlist.seekTo(seconds).catch((error: unknown) => {
        console.warn('Failed to seek audio', error);
      });
    },
    [playlist],
  );

  /** Puts the queue in order for a song the listener picked, before it is current. */
  const startFrom = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      const isSameSource = currentSourceKeyRef.current === sourceKey;
      const playingId = isSameSource ? (currentTrackRef.current?.id ?? null) : null;
      changeQueue(sourceKey, (queue) => startQueue(queue, track, playingId));
    },
    [changeQueue],
  );

  const restoreTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey, positionSeconds: number): void => {
      startFrom(track, sourceKey);
      setPlayingTrack(track, sourceKey);
      loadTrack(track, { autoplay: false });
      seekTo(positionSeconds);
    },
    [loadTrack, seekTo, setPlayingTrack, startFrom],
  );

  // Null unless playback failed, so normal progress never rebuilds the controls.
  const failedAtSeconds = status.failure === null ? null : status.currentTime;
  const hasEnded =
    !status.isPlaying && status.duration > 0 && status.duration - status.currentTime < END_MARGIN;
  const toggleCurrentTrack = useCallback((): void => {
    const currentTrack = currentTrackRef.current;
    if (currentTrack === null) return;

    if (failedAtSeconds !== null) {
      advancedFromRef.current = null;
      loadTrack(currentTrack, { autoplay: false });
      seekTo(failedAtSeconds);
      playlist.play();
      return;
    }

    // A song that still loads can be stopped too.
    const isStarting = status.isBuffering && playlist.isPlayRequested();
    const action = nextPlaybackAction(
      { currentTrackId: currentTrack.id, isPlaying: status.isPlaying || isStarting },
      currentTrack.id,
    );
    if (action === 'pause') {
      playlist.pause();
      return;
    }

    markCachedTrackActive(cachedUri(currentTrack) ? currentTrack : null);
    advancedFromRef.current = null;
    if (hasEnded) seekTo(0);
    playlist.play();
  }, [
    failedAtSeconds,
    hasEnded,
    loadTrack,
    playlist,
    seekTo,
    status.isBuffering,
    status.isPlaying,
  ]);

  const toggleTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      if (currentTrackRef.current?.id === track.id && currentSourceKeyRef.current === sourceKey) {
        toggleCurrentTrack();
        return;
      }
      startFrom(track, sourceKey);
      replaceTrack(track, sourceKey);
    },
    [replaceTrack, startFrom, toggleCurrentTrack],
  );
  /** Plays a song from the queue, which stays in the order it has. */
  const selectQueueTrack = useCallback(
    (track: Track): void => {
      if (currentTrackRef.current?.id === track.id) toggleCurrentTrack();
      else replaceTrack(track, currentSourceKeyRef.current);
    },
    [replaceTrack, toggleCurrentTrack],
  );

  // While something plays, the controls are about its queue and not the focused screen's. Reading
  // the ref during render is safe: every change of it also sets currentTrack, which re-renders.
  const shownSourceKey = currentTrack === null ? activeSourceKey : currentSourceKeyRef.current;
  const cyclePlaybackMode = useCallback((): void => {
    const sourceKey =
      currentTrackRef.current === null ? shownSourceKey : currentSourceKeyRef.current;
    const mode = nextPlaybackMode(modes[playbackScopeOf(sourceKey)]);
    changeQueue(sourceKey, (queue) =>
      changeQueueMode(queue, mode, currentTrackRef.current?.id ?? null),
    );
    setMode(playbackScopeOf(sourceKey), mode);
  }, [changeQueue, modes, setMode, shownSourceKey]);

  const activeQueueState = queues.get(shownSourceKey);
  const activeQueue = activeQueueState?.playbackTracks ?? EMPTY_TRACKS;
  const activeSourceTracks = activeQueueState?.tracks ?? EMPTY_TRACKS;
  const currentTrackId = currentTrack?.id ?? null;
  const hasNext = useMemo(
    () => hasNextTrack(activeQueue, activeSourceTracks, currentTrackId),
    [activeQueue, activeSourceTracks, currentTrackId],
  );

  const isRepeatingCurrent = activeQueueState?.playbackMode === 'repeat';

  useEffect(() => {
    playlist.setRepeatsCurrent(isRepeatingCurrent);
  }, [isRepeatingCurrent, playlist]);

  usePlaybackSession({
    currentTrack,
    currentSourceKey: currentSourceKeyRef.current,
    currentTime: status.currentTime,
    isPlaying: status.isPlaying,
    queues,
    restoreTrack,
  });

  useLockScreenResync({
    refreshLockScreen: playlist.refreshLockScreen,
    currentTrackId,
    isPlaying: status.isPlaying,
    currentTime: status.currentTime,
    isRepeatingCurrent,
  });

  useEffect(() => {
    if (!status.didJustFinish) {
      advancedFromRef.current = null;
      return;
    }
    // Native loops in repeat and advances by itself before the window end, so neither is JS's.
    if (isRepeatingCurrent || !isAtEnd()) return;

    const sourceKey = currentSourceKeyRef.current;
    const transition = advanceFinishedTrack(
      continuedQueue(sourceKey),
      currentTrackId,
      advancedFromRef.current,
    );
    advancedFromRef.current = transition.guardTrackId;
    if (transition.nextTrack) playTrack(transition.nextTrack, sourceKey);
  }, [
    continuedQueue,
    currentTrackId,
    isAtEnd,
    isRepeatingCurrent,
    playTrack,
    status.didJustFinish,
  ]);

  usePlayerPrefetch({
    queue: activeQueue,
    currentTrack,
    playbackMode: activeQueueState?.playbackMode ?? 'normal',
  });
  const supplyQueue = useQueueSupply({
    queues,
    currentTrackId,
    currentSourceKeyRef,
    onDrawn: addDrawnTracks,
  });

  const controls = useMemo<PlayerControls>(
    () => ({
      currentTrack,
      isPlaying: status.isPlaying,
      isBuffering: status.isBuffering,
      playbackFailure: status.failure,
      queueTracks: activeQueue,
      hasNext,
      hasPrevious: stepQueue(activeQueue, currentTrack?.id ?? null, -1) !== null,
      registerQueue,
      releaseQueue,
      supplyQueue,
      activateQueue: setActiveSourceKey,
      playbackModes: modes,
      playbackMode: modes[playbackScopeOf(shownSourceKey)],
      cyclePlaybackMode,
      changeSource,
      seekTo,
      toggleCurrentTrack,
      toggleTrack,
      selectQueueTrack,
      playTrackNext,
      removeQueueTrack,
      reorderQueueTrack,
      playNext: () => playStep(1),
      playPrevious: () => playStep(-1),
    }),
    [
      currentTrack,
      status.isPlaying,
      status.isBuffering,
      status.failure,
      activeQueue,
      hasNext,
      registerQueue,
      releaseQueue,
      supplyQueue,
      modes,
      shownSourceKey,
      cyclePlaybackMode,
      changeSource,
      seekTo,
      toggleCurrentTrack,
      toggleTrack,
      selectQueueTrack,
      playTrackNext,
      removeQueueTrack,
      reorderQueueTrack,
      playStep,
    ],
  );

  const progress = useMemo<PlayerProgress>(
    () => ({
      currentTime: status.currentTime,
      duration: status.duration > 0 ? status.duration : (currentTrack?.durationMs ?? 0) / 1000,
    }),
    [currentTrack, status.currentTime, status.duration],
  );

  const shownProgress = useWhileVisible(progress);

  usePlayReporting({ currentTrack, ...progress, reportPlay });

  const sleepFadeFactor = useSleepTimerEnforcement({
    isPlaying: status.isPlaying,
    ...progress,
    pause: playlist.pause,
  });
  usePlaybackVolume({
    gainDb: currentTrack?.gainDb,
    fadeFactor: sleepFadeFactor,
    setVolume: playlist.setVolume,
  });

  return (
    <PlayerContext.Provider value={controls}>
      <PlayerProgressContext.Provider value={shownProgress}>
        {children}
      </PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}
