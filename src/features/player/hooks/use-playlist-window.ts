import { useCallback, useEffect, useRef } from 'react';

import type { AudioPlaylistController } from '@/lib/audio-playlist';
import { cachedUri } from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';
import { lockScreenMetadata } from '../lock-screen.service';
import {
  buildPlaylistWindow,
  type PlaylistWindow,
  resolveNativeMove,
  type TrackNeighbours,
} from '../playlist-window.service';

type PlaylistWindowOptions = {
  readonly playlist: AudioPlaylistController;
  /** Previous/next of `track` in the playing source, using the same expressions as playStep. */
  readonly neighbours: (track: Track) => TrackNeighbours;
  /** Makes `track`, reached by `step` from the current track, current in JS state without touching native playback. */
  readonly onCurrentTrackChange: (track: Track, step: 1 | -1) => void;
};

type PlaylistWindowControls = {
  readonly loadTrack: (track: Track, options: { readonly autoplay: boolean }) => void;
  readonly unload: () => void;
};

function resolveUri(track: Track): string {
  return cachedUri(track) ?? track.uri;
}

/** Mirrors the JS queue into a native `[previous, current, next]` window and follows native moves. */
export function usePlaylistWindow({
  playlist,
  neighbours,
  onCurrentTrackChange,
}: PlaylistWindowOptions): PlaylistWindowControls {
  const windowRef = useRef<PlaylistWindow | null>(null);

  const loadTrack = useCallback(
    (track: Track, { autoplay }: { readonly autoplay: boolean }): void => {
      const window = buildPlaylistWindow(track, neighbours(track), resolveUri);
      windowRef.current = window;
      playlist.load(
        window.entries.map((entry) => entry.uri),
        window.currentIndex,
      );
      playlist.showOnLockScreen(lockScreenMetadata(track));
      if (autoplay) playlist.play();
    },
    [neighbours, playlist],
  );

  const unload = useCallback((): void => {
    windowRef.current = null;
    playlist.clear();
    playlist.hideFromLockScreen();
  }, [playlist]);

  useEffect(() => {
    // Native has already moved (remote control or auto-advance): read its live index and
    // either adopt the move or correct it with a full load of what in-app controls would play.
    const handleTrackChanged = (): void => {
      const window = windowRef.current;
      const jsCurrent = window?.entries[window.currentIndex]?.track;
      if (!window || !jsCurrent) return;

      const move = resolveNativeMove(window, playlist.currentIndex(), neighbours(jsCurrent));
      switch (move.kind) {
        case 'unchanged':
          return;
        case 'adopt':
          windowRef.current = move.window;
          onCurrentTrackChange(move.track, move.step);
          playlist.showOnLockScreen(lockScreenMetadata(move.track));
          return;
        case 'correct':
          if (move.track === null) {
            loadTrack(jsCurrent, { autoplay: move.step === -1 });
            return;
          }
          onCurrentTrackChange(move.track, move.step);
          loadTrack(move.track, { autoplay: true });
          return;
        case 'unexpected':
          console.warn('Unexpected native playlist index', {
            nativeIndex: move.nativeIndex,
            windowLength: window.entries.length,
          });
          loadTrack(jsCurrent, { autoplay: true });
          return;
      }
    };
    return playlist.subscribeToTrackChanges(handleTrackChanged);
  }, [loadTrack, neighbours, onCurrentTrackChange, playlist]);

  return { loadTrack, unload };
}
