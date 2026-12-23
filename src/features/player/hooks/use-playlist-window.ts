import { useCallback, useEffect, useRef } from 'react';
import { lockScreenMetadata } from '@/features/player/lock-screen.service';
import {
  buildPlaylistWindow,
  hasLongHistory,
  isAtWindowEnd,
  type PlaylistWindow,
  reconcileUpcoming,
  resolveNativeMove,
  type TrackNeighbours,
} from '@/features/player/playlist-window.service';
import type { AudioPlaylistController } from '@/lib/audio-playlist';
import { saveCover, savedCoverUri } from '@/lib/cover-files';
import { cachedUri, subscribeToTrackCache } from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';

type PlaylistWindowOptions = {
  readonly playlist: AudioPlaylistController;
  readonly currentTrack: Track | null;
  /** The playing source's order around `track`, from the same queues as playStep. */
  readonly neighbours: (track: Track) => TrackNeighbours;
  /** Makes `track`, reached by `step` from the current track, current in JS state without touching native playback. */
  readonly onCurrentTrackChange: (track: Track, step: 1 | -1) => void;
};

type PlaylistWindowControls = {
  readonly loadTrack: (track: Track, options: { readonly autoplay: boolean }) => void;
  readonly unload: () => void;
  /** Whether native sits on the window's last entry, so a finish there is JS's to advance. */
  readonly isAtEnd: () => boolean;
};

function resolveUri(track: Track): string {
  return cachedUri(track) ?? track.uri;
}

/** Mirrors the JS queue into a native `[...history, current, ...upcoming]` window and follows native moves. */
export function usePlaylistWindow({
  playlist,
  currentTrack,
  neighbours,
  onCurrentTrackChange,
}: PlaylistWindowOptions): PlaylistWindowControls {
  const windowRef = useRef<PlaylistWindow | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a replaced playlist starts empty, so the mirror of the old one is dropped
  useEffect(
    () => () => {
      windowRef.current = null;
    },
    [playlist],
  );

  const showOnLockScreen = useCallback(
    (track: Track): void => {
      const coverUri = savedCoverUri(track);
      playlist.showOnLockScreen(lockScreenMetadata(track, coverUri));
      if (coverUri !== null) return;
      void saveCover(track).then((savedUri) => {
        const window = windowRef.current;
        const isStillShown = window?.entries[window.currentIndex]?.track.id === track.id;
        if (savedUri === null || !isStillShown) return;
        playlist.showOnLockScreen(lockScreenMetadata(track, savedUri));
      });
    },
    [playlist],
  );

  const loadTrack = useCallback(
    (track: Track, { autoplay }: { readonly autoplay: boolean }): void => {
      const window = buildPlaylistWindow(track, neighbours(track), resolveUri);
      windowRef.current = window;
      playlist.load(
        window.entries.map((entry) => entry.uri),
        window.currentIndex,
      );
      showOnLockScreen(track);
      if (autoplay) playlist.play();
    },
    [neighbours, playlist, showOnLockScreen],
  );

  const unload = useCallback((): void => {
    windowRef.current = null;
    playlist.clear();
    playlist.hideFromLockScreen();
  }, [playlist]);

  const isAtEnd = useCallback((): boolean => {
    const window = windowRef.current;
    return window !== null && isAtWindowEnd(window, playlist.currentIndex());
  }, [playlist]);

  // Keeps the entries after the current one a prefix of the JS upcoming order, on queue edits,
  // track changes and cache changes. Only the tail is edited; history is never touched in place.
  const syncUpcoming = useCallback((): void => {
    const window = windowRef.current;
    if (
      !window ||
      !currentTrack ||
      window.entries[window.currentIndex]?.track.id !== currentTrack.id
    )
      return;
    // Native moved and its trackChanged is still pending: that handler re-windows first, and the
    // re-render it causes syncs the tail again. Editing now would misalign mirror and native.
    if (playlist.currentIndex() !== window.currentIndex) return;

    const change = reconcileUpcoming(window, neighbours(currentTrack).after, resolveUri);
    if (change.kind === 'unchanged') return;
    playlist.replaceUpcoming(change.uris);
    windowRef.current = change.window;
  }, [currentTrack, neighbours, playlist]);

  useEffect(() => {
    syncUpcoming();
    return subscribeToTrackCache(syncUpcoming);
  }, [syncUpcoming]);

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
          if (hasLongHistory(move.window)) {
            onCurrentTrackChange(move.track, move.step);
            loadTrack(move.track, { autoplay: true });
            return;
          }
          windowRef.current = move.window;
          onCurrentTrackChange(move.track, move.step);
          showOnLockScreen(move.track);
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
  }, [loadTrack, neighbours, onCurrentTrackChange, playlist, showOnLockScreen]);

  return { loadTrack, unload, isAtEnd };
}
