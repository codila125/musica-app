import { describe, expect, it, mock } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';
import type { PlaybackSession } from '@/features/player/playback-session.service';
import { makeQueue, makeTrack } from '@/features/player/test-helpers';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import type { Track } from '@/shared/types/track';

await mockSecureStore();

const { loadPlaybackSession, savePlaybackSession } = await import(
  '@/features/player/playback-session.store'
);
const { usePlaybackSession } = await import('./use-playback-session');

type SessionProps = {
  readonly currentTrack: Track | null;
  readonly currentSourceKey: string | null;
  readonly currentTime: number;
  readonly isPlaying: boolean;
  readonly queues: ReadonlyMap<string | null, { readonly tracks: readonly Track[] }>;
};

const TRACKS = makeQueue(['a', 'b', 'c']);
const SAVED_SESSION: PlaybackSession = { sourceKey: 'jellyfin', trackId: 'b', positionSeconds: 42 };

const IDLE: SessionProps = {
  currentTrack: null,
  currentSourceKey: null,
  currentTime: 0,
  isPlaying: false,
  queues: new Map(),
};

function playing(trackId: string, currentTime: number): SessionProps {
  return {
    currentTrack: TRACKS.find((track) => track.id === trackId) ?? null,
    currentSourceKey: 'jellyfin',
    currentTime,
    isPlaying: true,
    queues: new Map([['jellyfin', { tracks: TRACKS }]]),
  };
}

function renderSession(initialProps: SessionProps) {
  const restoreTrack = mock((_track: Track, _sourceKey: string | null, _seconds: number) => {});
  const view = renderHook((props: SessionProps) => usePlaybackSession({ ...props, restoreTrack }), {
    initialProps,
  });
  return { ...view, restoreTrack };
}

describe('usePlaybackSession', () => {
  it('restores the saved track once its source queue is registered', async () => {
    // Given a saved session and a player that has not loaded its source yet
    await savePlaybackSession(SAVED_SESSION);
    const { rerender, restoreTrack } = renderSession(IDLE);

    // When the saved source registers a queue holding the saved track
    rerender({ ...IDLE, queues: new Map([['jellyfin', { tracks: TRACKS }]]) });

    // Then the saved track is restored at its saved position
    await waitFor(() => expect(restoreTrack).toHaveBeenCalledTimes(1));
    expect(restoreTrack.mock.calls[0]).toEqual([makeTrack('b'), 'jellyfin', 42]);
  });

  it('keeps a track the listener started before the session loaded', async () => {
    // Given a saved session
    await savePlaybackSession(SAVED_SESSION);

    // When the listener is already playing another track as the source registers
    const { restoreTrack } = renderSession({ ...playing('c', 1), isPlaying: false });

    // Then the saved session does not replace it
    await waitFor(async () => expect((await loadPlaybackSession())?.trackId).toBe('c'));
    expect(restoreTrack).not.toHaveBeenCalled();
  });

  it('saves a newly started track from its beginning', async () => {
    // Given a track playing
    const { rerender } = renderSession(playing('a', 30));

    // When playback moves to the next track before its position updates
    rerender(playing('b', 30));

    // Then the new track is saved at its start
    await waitFor(async () =>
      expect(await loadPlaybackSession()).toEqual({
        sourceKey: 'jellyfin',
        trackId: 'b',
        positionSeconds: 0,
      }),
    );
  });

  it('saves the position as playback progresses', async () => {
    // Given a track that has just started
    const { rerender } = renderSession(playing('a', 0));

    // When it has played for ten seconds
    rerender(playing('a', 10));

    // Then the new position is saved
    await waitFor(async () => expect((await loadPlaybackSession())?.positionSeconds).toBe(10));
  });

  it('saves the position when playback pauses', async () => {
    // Given a track playing at three seconds
    const { rerender } = renderSession(playing('a', 0));
    rerender(playing('a', 3));

    // When the listener pauses
    rerender({ ...playing('a', 3), isPlaying: false });

    // Then the paused position is saved
    await waitFor(async () => expect((await loadPlaybackSession())?.positionSeconds).toBe(3));
  });

  it('leaves the saved session alone while nothing is playing', async () => {
    // Given a saved session
    await savePlaybackSession(SAVED_SESSION);

    // When the player starts up empty
    renderSession(IDLE);

    // Then the saved session is kept for restoring
    await waitFor(async () => expect(await loadPlaybackSession()).toEqual(SAVED_SESSION));
  });
});
