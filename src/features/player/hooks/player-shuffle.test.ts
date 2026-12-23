import { describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import { PlayerProvider } from '@/features/player/player-provider';
import { makeQueue } from '@/features/player/test-helpers';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import type { Track } from '@/shared/types/track';

await mockSecureStore();

const { cycleModeTo, pressPlayNext, setupPlayerWindowHarness } = await import(
  './player-window.test-support'
);
const { usePlayerControls } = await import('./use-player');

setupPlayerWindowHarness();

const LIBRARY = makeQueue(Array.from({ length: 40 }, (_, index) => `song-${index}`));
const drawRandom = async (): Promise<readonly Track[]> => LIBRARY;
const SUPPLY = { loadMore: null, drawRandom };

async function playThrough(
  view: { readonly result: { readonly current: ReturnType<typeof usePlayerControls> } },
  count: number,
): Promise<readonly (string | undefined)[]> {
  const heard = [view.result.current.currentTrack?.id];
  for (let song = 1; song < count; song += 1) {
    pressPlayNext(view, 1);
    // Lets the songs that were asked for arrive.
    await act(async () => {});
    heard.push(view.result.current.currentTrack?.id);
  }
  return heard;
}

describe('shuffled playback', () => {
  it('plays every song of the library before one repeats in shuffle mode', async () => {
    // Given a library of 40 songs of which the page has loaded 12
    const loaded = LIBRARY.slice(0, 12);
    const view = renderHook(
      () => usePlayerControls(loaded, 'local', { hasMore: true, supply: SUPPLY }),
      { wrapper: PlayerProvider },
    );
    await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));
    await cycleModeTo(view, 'shuffle');
    act(() => view.result.current.toggleTrack(loaded[0] as Track));

    // When 40 songs play
    const heard = await playThrough(view, 40);

    // Then all of them were different
    expect(new Set(heard).size).toBe(40);
  });

  it('plays every song of the library before one repeats after the Shuffle button', async () => {
    // Given the Shuffle button lined up 15 of 40 songs
    const mixed = LIBRARY.slice(20, 35);
    const view = renderHook(
      ({ tracks, isRandom }: { readonly tracks: readonly Track[]; readonly isRandom: boolean }) =>
        usePlayerControls(tracks, 'local', { isRandom, supply: SUPPLY }),
      {
        initialProps: { tracks: LIBRARY.slice(0, 12), isRandom: false },
        wrapper: PlayerProvider,
      },
    );
    await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));
    act(() => view.result.current.toggleTrack(mixed[0] as Track));
    view.rerender({ tracks: mixed, isRandom: true });

    // When 40 songs play
    const heard = await playThrough(view, 40);

    // Then all of them were different
    expect(new Set(heard).size).toBe(40);
  });

  it('loads the next page before a queue in order runs out', async () => {
    // Given a queue in order whose page has more songs
    let loads = 0;
    const supply = {
      loadMore: () => {
        loads += 1;
      },
      drawRandom,
    };
    const loaded = LIBRARY.slice(0, 12);
    const view = renderHook(() => usePlayerControls(loaded, 'local', { hasMore: true, supply }), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));

    // When a song near the end plays
    act(() => view.result.current.toggleTrack(loaded[8] as Track));

    // Then the next page is asked for once
    expect(loads).toBe(1);
  });
});

describe('controls of another screen', () => {
  it('go on with the queue that plays', async () => {
    // Given a playlist playing while another screen is in front
    const playlist = makeQueue(['a', 'b', 'c']);
    const library = makeQueue(['x', 'y']);
    const { result } = renderHook(
      () => ({
        playlist: usePlayerControls(playlist, 'playlist:one', { isFocused: false }),
        library: usePlayerControls(library, 'local', { isFocused: true }),
      }),
      { wrapper: PlayerProvider },
    );
    await waitFor(() => expect(result.current.library.queueTracks).toEqual(library));
    act(() => result.current.playlist.toggleTrack(playlist[0] as Track));

    // When Next is pressed on the screen in front
    act(() => result.current.library.playNext());

    // Then the playlist goes on and is the queue that is shown
    expect(result.current.library.currentTrack?.id).toBe('b');
    expect(result.current.library.queueTracks).toEqual(playlist);
  });

  it('line up a song from their own list next', async () => {
    // Given a playlist playing while another screen is in front
    const playlist = makeQueue(['a', 'b']);
    const library = makeQueue(['x']);
    const { result } = renderHook(
      () => ({
        playlist: usePlayerControls(playlist, 'playlist:one', { isFocused: false }),
        library: usePlayerControls(library, 'local', { isFocused: true }),
      }),
      { wrapper: PlayerProvider },
    );
    act(() => result.current.playlist.toggleTrack(playlist[0] as Track));

    // When its song is marked to play next
    act(() => result.current.library.playTrackNext(library[0] as Track));

    // Then it comes right after the playing one
    expect(result.current.library.queueTracks.map(({ id }) => id)).toEqual(['a', 'x', 'b']);
  });
});
