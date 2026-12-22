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
import type { Track } from '@/shared/types/track';
import { useLockScreenResync } from './hooks/use-lock-screen-resync';
import { usePlaybackSession } from './hooks/use-playback-session';
import { usePlaybackVolume } from './hooks/use-playback-volume';
import { usePlayerPrefetch } from './hooks/use-player-prefetch';
import { usePlaylistWindow } from './hooks/use-playlist-window';
import { useQueueContinuation } from './hooks/use-queue-continuation';
import { type PlayerSourceKey, useQueueRegistry } from './hooks/use-queue-registry';
import { advanceFinishedTrack, nextPlaybackAction } from './player.service';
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
  moveTrackNext,
  moveUpcomingTrack,
  removeUpcomingTrack,
  splitQueueAt,
  stepQueue,
} from './queue.service';

export { useSharedPlayerControls, useSharedPlayerProgress } from './player-context';
export type { PlayerSourceKey };

export function PlayerProvider({ children }: PropsWithChildren): ReactElement {
  const { playlist, status } = useAudioPlaylistController();
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const currentSourceKeyRef = useRef<PlayerSourceKey>(null);
  const advancedFromRef = useRef<string | null>(null);
  const {
    queues,
    setQueues,
    activeSourceKey,
    setActiveSourceKey,
    registerQueue,
    releaseQueue,
    activateQueue,
    updatePlaybackTracks,
  } = useQueueRegistry(currentSourceKeyRef);

  const { playbackTracksOf, continuedQueue, drawUpcoming } = useQueueContinuation({
    queues,
    currentTrackRef,
    updatePlaybackTracks,
  });

  const setPlayingTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      currentTrackRef.current = track;
      currentSourceKeyRef.current = sourceKey;
      setActiveSourceKey(sourceKey);
      setCurrentTrack(track);
      markCachedTrackActive(cachedUri(track) ? track : null);
    },
    [setActiveSourceKey],
  );

  const neighbours = useCallback(
    (track: Track): TrackNeighbours => {
      const sourceKey = currentSourceKeyRef.current;
      return {
        before: splitQueueAt(playbackTracksOf(sourceKey), track.id).before,
        // Padded with the following rounds, so even a short queue fills the fixed timeline (ADR-10).
        after: drawUpcoming(sourceKey, track.id, MAX_WINDOW_SIZE - 1),
      };
    },
    [drawUpcoming, playbackTracksOf],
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
      setQueues((currentQueues) => {
        const nextQueue = currentQueues.get(sourceKey);
        if (currentQueues.size === (nextQueue ? 1 : 0)) return currentQueues;
        return nextQueue ? new Map([[sourceKey, nextQueue]]) : new Map();
      });
      setCurrentTrack(null);
      markCachedTrackActive(null);
      unload();
    },
    [unload, setActiveSourceKey, setQueues],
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
    (sourceKey: PlayerSourceKey, step: 1 | -1): void => {
      const queue = step === 1 ? continuedQueue(sourceKey) : playbackTracksOf(sourceKey);
      setActiveSourceKey(sourceKey);
      const track = stepQueue(queue, currentTrackRef.current?.id ?? null, step);
      if (track) replaceTrack(track, sourceKey);
    },
    [continuedQueue, playbackTracksOf, replaceTrack, setActiveSourceKey],
  );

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
        moveUpcomingTrack(queue.playbackTracks, currentTrackId, {
          trackIdToMove: track.id,
          targetIndex,
        }),
      );
    },
    [updatePlaybackTracks],
  );

  const seekTo = useCallback(
    (seconds: number): void => {
      void playlist.seekTo(seconds).catch((error: unknown) => {
        console.warn('Failed to seek audio', error);
      });
    },
    [playlist],
  );

  const restoreTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey, positionSeconds: number): void => {
      setPlayingTrack(track, sourceKey);
      loadTrack(track, { autoplay: false });
      seekTo(positionSeconds);
    },
    [loadTrack, seekTo, setPlayingTrack],
  );

  // Null unless playback failed, so normal progress never rebuilds the controls.
  const failedAtSeconds = status.failure === null ? null : status.currentTime;
  const toggleCurrentTrack = useCallback((): void => {
    const currentTrack = currentTrackRef.current;
    if (currentTrack === null) return;

    if (failedAtSeconds !== null) {
      advancedFromRef.current = null;
      restoreTrack(currentTrack, currentSourceKeyRef.current, failedAtSeconds);
      playlist.play();
      return;
    }

    const action = nextPlaybackAction(
      { currentTrackId: currentTrack.id, isPlaying: status.isPlaying },
      currentTrack.id,
    );
    if (action === 'pause') {
      playlist.pause();
      return;
    }

    markCachedTrackActive(cachedUri(currentTrack) ? currentTrack : null);
    advancedFromRef.current = null;
    playlist.play();
  }, [failedAtSeconds, playlist, restoreTrack, status.isPlaying]);

  const toggleTrack = useCallback(
    (track: Track, sourceKey: PlayerSourceKey): void => {
      setActiveSourceKey(sourceKey);
      if (currentTrackRef.current?.id === track.id && currentSourceKeyRef.current === sourceKey) {
        toggleCurrentTrack();
        return;
      }
      replaceTrack(track, sourceKey);
    },
    [replaceTrack, toggleCurrentTrack, setActiveSourceKey],
  );

  const activeQueueState = queues.get(activeSourceKey);
  const activeQueue = activeQueueState?.playbackTracks ?? EMPTY_TRACKS;
  const activePlaybackMode = activeQueueState?.playbackMode ?? 'normal';
  const activeSourceTracks = activeQueueState?.tracks ?? EMPTY_TRACKS;
  const currentTrackId = currentTrack?.id ?? null;
  const hasNext = useMemo(
    () => hasNextTrack(activeQueue, activeSourceTracks, currentTrackId),
    [activeQueue, activeSourceTracks, currentTrackId],
  );

  // Repeat follows the playing source, not the focused screen's. Reading the ref during render
  // is safe: every playing-source change also sets currentTrack, which re-renders.
  const isRepeatingCurrent = queues.get(currentSourceKeyRef.current)?.playbackMode === 'repeat';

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

  usePlayerPrefetch({ queue: activeQueue, currentTrack, playbackMode: activePlaybackMode });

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
      status.isPlaying,
      status.isBuffering,
      status.failure,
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
      currentTime: status.currentTime,
      duration: status.duration > 0 ? status.duration : (currentTrack?.durationMs ?? 0) / 1000,
    }),
    [currentTrack, status.currentTime, status.duration],
  );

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
      <PlayerProgressContext.Provider value={progress}>{children}</PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}
