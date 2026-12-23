import {
  type AudioLockScreenOptions,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlaylistStatus,
} from 'expo-audio';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { type PlaybackFailure, playbackFailureIn } from './playback-failure';

// Static so the hook never recreates the native playlist; sources are managed imperatively.
const PLAYLIST_OPTIONS = { updateInterval: 500 } as const;
// expo-audio 58.0.12 never prepares its Android player again after an error, so a failed playlist
// stays silent for good. Changed options are what make the hook build a new one; alternating
// between these two replaces it after every failure.
const REPLACEMENT_PLAYLIST_OPTIONS = { updateInterval: 501 } as const;
// Seek buttons are left out so native shows Previous / Play-Pause / Next with a scrub bar.
const LOCK_SCREEN_OPTIONS = {
  showNextTrack: true,
  showPreviousTrack: true,
} as const satisfies AudioLockScreenOptions;

export type LockScreenMetadata = {
  readonly title: string;
  readonly artist?: string;
  readonly artworkUrl?: string;
};

type PlaybackStatus = {
  readonly isPlaying: boolean;
  /** Seconds. */
  readonly currentTime: number;
  /** Seconds, 0 when unknown. */
  readonly duration: number;
  readonly didJustFinish: boolean;
  readonly isBuffering: boolean;
  /** Why the loaded track stopped, until something is loaded again. */
  readonly failure: PlaybackFailure | null;
};

type FailedPlayback = Pick<PlaybackStatus, 'currentTime' | 'duration'> & {
  readonly reason: PlaybackFailure;
};

type LockScreenState = { readonly status: 'inactive' } | { readonly status: 'active' };

export type AudioPlaylistController = {
  /** Replaces every native item with `uris` and selects `startIndex`. Does not start playback. */
  readonly load: (uris: readonly string[], startIndex: number) => void;
  /** Replaces the native items after the current one with `uris`, without touching the current item. */
  readonly replaceUpcoming: (uris: readonly string[]) => void;
  /** Removes every native item. */
  readonly clear: () => void;
  /** The live native index, read synchronously. */
  readonly currentIndex: () => number;
  readonly showOnLockScreen: (metadata: LockScreenMetadata) => void;
  /**
   * Makes the media session republish the live position without rebuilding it, by toggling
   * playback. Does nothing unless native is playing.
   */
  readonly refreshLockScreen: () => void;
  readonly hideFromLockScreen: () => void;
  readonly play: () => void;
  readonly pause: () => void;
  /** Whether it was last told to play, also while the song is still loading. */
  readonly isPlayRequested: () => boolean;
  readonly seekTo: (seconds: number) => Promise<void>;
  readonly setRepeatsCurrent: (isRepeating: boolean) => void;
  /** 0 is silent, 1 is full volume. */
  readonly setVolume: (volume: number) => void;
  readonly subscribeToTrackChanges: (listener: () => void) => () => void;
};

export type AudioPlaylistState = {
  /** Stable until a failure replaces the native playlist, so callbacks can depend on it. */
  readonly playlist: AudioPlaylistController;
  readonly status: PlaybackStatus;
};

function makeController(playlist: AudioPlaylist, onReload: () => void): AudioPlaylistController {
  const addAll = (uris: readonly string[]): void => {
    for (const uri of uris) playlist.add({ uri });
  };
  // Lives with the controls so a new playlist instance starts inactive.
  let lockScreen: LockScreenState = { status: 'inactive' };
  // Never read `playlist.loop`: in expo-audio 58.0.10-58.0.11 its Android getter skips runOnMain
  // and throws "Player is accessed on the wrong thread". New playlists start at 'none'.
  let loopMode: AudioPlaylistLoopMode = 'none';
  let lastMetadata: LockScreenMetadata | null = null;
  // The native item count, and the count the active media session last cached.
  let nativeCount = 0;
  let activatedCount = 0;
  let isPlayRequested = false;

  // expo-audio 58.0.10-58.0.11 wraps the session's player listener so only metadata events reach
  // it; a connected media3 controller therefore keeps the timeline it saw at connect.
  // Re-activating is the only JS-side way to hand it a longer timeline, and it drops the shade
  // card while the session rebuilds, so the player keeps native moves inside the loaded timeline
  // (ADR-9).
  const activateLockScreen = (metadata: LockScreenMetadata): void => {
    playlist.setActiveForLockScreen(true, metadata, LOCK_SCREEN_OPTIONS);
    lockScreen = { status: 'active' };
    lastMetadata = metadata;
    activatedCount = nativeCount;
  };

  return {
    load: (uris, startIndex) => {
      onReload();
      playlist.clear();
      addAll(uris);
      nativeCount = uris.length;
      // On iOS skipTo rebuilds the queue, so only issue it when it changes the selection.
      if (startIndex > 0) playlist.skipTo(startIndex);
    },
    replaceUpcoming: (uris) => {
      for (let index = playlist.trackCount - 1; index > playlist.currentIndex; index -= 1) {
        playlist.remove(index);
      }
      addAll(uris);
      nativeCount = playlist.trackCount;
      // Only a tail that grew past the session's cached timeline can make the next native move
      // invalid, so leave same-size edits (queue swaps, cache URIs) connected.
      if (lockScreen.status === 'active' && lastMetadata !== null && nativeCount > activatedCount) {
        activateLockScreen(lastMetadata);
      }
    },
    clear: () => {
      onReload();
      playlist.clear();
      nativeCount = 0;
    },
    currentIndex: () => playlist.currentIndex,
    showOnLockScreen: (metadata) => {
      if (lockScreen.status === 'inactive') {
        activateLockScreen(metadata);
        return;
      }
      // Only a load past the cached timeline needs a rebuild. A same-track reload keeps the
      // session too: a rebuild drops the shade card, and rapid taps reach this path (ADR-10).
      if (nativeCount > activatedCount) {
        activateLockScreen(metadata);
        return;
      }
      playlist.updateLockScreenMetadata(metadata);
      lastMetadata = metadata;
    },
    refreshLockScreen: () => {
      // `playing` reads ExoPlayer on the main thread, so it is current even when JS status lags.
      // Skipping when stopped keeps a user pause in place and avoids re-requesting audio focus
      // that another app holds (a DELAYED grant would leave playback waiting).
      if (lockScreen.status === 'inactive' || !playlist.playing) return;
      // expo-audio's service listener answers a play-state change by republishing the session's
      // playback state from the live player; media3's own periodic update stops after a pause.
      playlist.pause();
      playlist.play();
    },
    hideFromLockScreen: () => {
      if (lockScreen.status === 'inactive') return;
      playlist.setActiveForLockScreen(false);
      lockScreen = { status: 'inactive' };
      activatedCount = 0;
    },
    play: () => {
      isPlayRequested = true;
      playlist.play();
    },
    pause: () => {
      isPlayRequested = false;
      playlist.pause();
    },
    isPlayRequested: () => isPlayRequested,
    seekTo: (seconds) => playlist.seekTo(seconds),
    setRepeatsCurrent: (isRepeating) => {
      const loop = isRepeating ? 'single' : 'none';
      if (loopMode === loop) return;
      playlist.loop = loop;
      loopMode = loop;
    },
    setVolume: (volume) => {
      playlist.volume = volume;
    },
    subscribeToTrackChanges: (listener) => {
      const subscription = playlist.addListener('trackChanged', () => listener());
      return () => subscription.remove();
    },
  };
}

export function useAudioPlaylistController(): AudioPlaylistState {
  const [failureCount, setFailureCount] = useState(0);
  const [failed, setFailed] = useState<FailedPlayback | null>(null);
  const playlist = useAudioPlaylist(
    failureCount % 2 === 0 ? PLAYLIST_OPTIONS : REPLACEMENT_PLAYLIST_OPTIONS,
  );
  const { playing, currentTime, duration, didJustFinish, isBuffering } =
    useAudioPlaylistStatus(playlist);

  useEffect(() => {
    let hasFailed = false;
    const subscription = playlist.addListener('playlistStatusUpdate', (status) => {
      const reason = playbackFailureIn(status);
      if (reason === null || hasFailed) return;
      hasFailed = true;
      setFailed({ reason, currentTime: status.currentTime, duration: status.duration });
      setFailureCount((count) => count + 1);
    });
    return () => subscription.remove();
  }, [playlist]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error: unknown) => {
      console.warn('Failed to configure audio mode', error);
    });
  }, []);

  const clearFailure = useCallback((): void => setFailed(null), []);
  const controller = useMemo(
    () => makeController(playlist, clearFailure),
    [clearFailure, playlist],
  );
  return useMemo(
    () => ({
      playlist: controller,
      // The replacement playlist starts at zero, so a failure keeps where the track stopped.
      status: failed
        ? {
            isPlaying: false,
            currentTime: failed.currentTime,
            duration: failed.duration,
            didJustFinish: false,
            isBuffering: false,
            failure: failed.reason,
          }
        : {
            isPlaying: playing,
            currentTime,
            duration,
            didJustFinish,
            isBuffering,
            failure: null,
          },
    }),
    [controller, playing, currentTime, duration, didJustFinish, isBuffering, failed],
  );
}
