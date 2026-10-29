import {
  type AudioLockScreenOptions,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlaylistStatus,
} from 'expo-audio';
import { useEffect, useMemo } from 'react';

// Static so the hook never recreates the native playlist; sources are managed imperatively.
const PLAYLIST_OPTIONS = { updateInterval: 500 } as const;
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

export type PlaybackStatus = {
  readonly isPlaying: boolean;
  /** Seconds. */
  readonly currentTime: number;
  /** Seconds, 0 when unknown. */
  readonly duration: number;
  readonly didJustFinish: boolean;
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
  readonly seekTo: (seconds: number) => Promise<void>;
  readonly setRepeatsCurrent: (isRepeating: boolean) => void;
  readonly subscribeToTrackChanges: (listener: () => void) => () => void;
};

export type AudioPlaylistState = {
  /** Stable for the playlist's lifetime, so callbacks can depend on it. */
  readonly playlist: AudioPlaylistController;
  readonly status: PlaybackStatus;
};

function sameMetadata(left: LockScreenMetadata | null, right: LockScreenMetadata): boolean {
  return (
    left !== null &&
    left.title === right.title &&
    left.artist === right.artist &&
    left.artworkUrl === right.artworkUrl
  );
}

function makeController(playlist: AudioPlaylist): AudioPlaylistController {
  const addAll = (uris: readonly string[]): void => {
    for (const uri of uris) playlist.add({ uri });
  };
  // Lives with the controls so a new playlist instance starts inactive.
  let lockScreen: LockScreenState = { status: 'inactive' };
  // Never read `playlist.loop`: in expo-audio 58.0.10 its Android getter skips runOnMain and
  // throws "Player is accessed on the wrong thread". New playlists start at 'none'.
  let loopMode: AudioPlaylistLoopMode = 'none';
  let lastMetadata: LockScreenMetadata | null = null;
  // The native item count, and the count the active media session last cached.
  let nativeCount = 0;
  let activatedCount = 0;

  // expo-audio 58.0.10 wraps the session's player listener so only metadata events reach it; a
  // connected media3 controller therefore keeps the timeline it saw at connect. Re-activating is
  // the only JS-side way to hand it a longer timeline, and it drops the shade card while the
  // session rebuilds, so the player keeps native moves inside the loaded timeline (ADR-9).
  const activateLockScreen = (metadata: LockScreenMetadata): void => {
    playlist.setActiveForLockScreen(true, metadata, LOCK_SCREEN_OPTIONS);
    lockScreen = { status: 'active' };
    lastMetadata = metadata;
    activatedCount = nativeCount;
  };

  return {
    load: (uris, startIndex) => {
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
      playlist.clear();
      nativeCount = 0;
    },
    currentIndex: () => playlist.currentIndex,
    showOnLockScreen: (metadata) => {
      if (lockScreen.status === 'inactive') {
        activateLockScreen(metadata);
        return;
      }
      // A same-track reload makes the metadata update a no-op, so rebuild to refresh the session.
      if (nativeCount > activatedCount || sameMetadata(lastMetadata, metadata)) {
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
    play: () => playlist.play(),
    pause: () => playlist.pause(),
    seekTo: (seconds) => playlist.seekTo(seconds),
    setRepeatsCurrent: (isRepeating) => {
      const loop = isRepeating ? 'single' : 'none';
      if (loopMode === loop) return;
      playlist.loop = loop;
      loopMode = loop;
    },
    subscribeToTrackChanges: (listener) => {
      const subscription = playlist.addListener('trackChanged', () => listener());
      return () => subscription.remove();
    },
  };
}

export function useAudioPlaylistController(): AudioPlaylistState {
  const playlist = useAudioPlaylist(PLAYLIST_OPTIONS);
  const { playing, currentTime, duration, didJustFinish } = useAudioPlaylistStatus(playlist);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error: unknown) => {
      console.warn('Failed to configure audio mode', error);
    });
  }, []);

  const controller = useMemo(() => makeController(playlist), [playlist]);
  return useMemo(
    () => ({
      playlist: controller,
      status: { isPlaying: playing, currentTime, duration, didJustFinish },
    }),
    [controller, playing, currentTime, duration, didJustFinish],
  );
}
