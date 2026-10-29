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

function makeController(playlist: AudioPlaylist): AudioPlaylistController {
  const addAll = (uris: readonly string[]): void => {
    for (const uri of uris) playlist.add({ uri });
  };
  // Lives with the controls so a new playlist instance starts inactive.
  let lockScreen: LockScreenState = { status: 'inactive' };
  // Never read `playlist.loop`: in expo-audio 58.0.10 its Android getter skips runOnMain and
  // throws "Player is accessed on the wrong thread". New playlists start at 'none'.
  let loopMode: AudioPlaylistLoopMode = 'none';

  return {
    load: (uris, startIndex) => {
      playlist.clear();
      addAll(uris);
      // On iOS skipTo rebuilds the queue, so only issue it when it changes the selection.
      if (startIndex > 0) playlist.skipTo(startIndex);
    },
    replaceUpcoming: (uris) => {
      for (let index = playlist.trackCount - 1; index > playlist.currentIndex; index -= 1) {
        playlist.remove(index);
      }
      addAll(uris);
    },
    clear: () => playlist.clear(),
    currentIndex: () => playlist.currentIndex,
    showOnLockScreen: (metadata) => {
      if (lockScreen.status === 'active') {
        playlist.updateLockScreenMetadata(metadata);
        return;
      }
      playlist.setActiveForLockScreen(true, metadata, LOCK_SCREEN_OPTIONS);
      lockScreen = { status: 'active' };
    },
    hideFromLockScreen: () => {
      if (lockScreen.status === 'inactive') return;
      playlist.setActiveForLockScreen(false);
      lockScreen = { status: 'inactive' };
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
