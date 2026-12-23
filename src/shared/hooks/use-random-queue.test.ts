import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import { dismissNotice, getNotice } from '@/shared/overlays/notice.store';
import type { Track } from '@/shared/types/track';

import { useRandomQueue } from './use-random-queue';

const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});

function makeTrack(id: string): Track {
  return { id, uri: `file:///music/${id}.mp3`, title: id, durationMs: 1_000 };
}

const RANDOM_TRACKS = [makeTrack('first'), makeTrack('second')];
const loadRandomTracks = async (): Promise<readonly Track[]> => RANDOM_TRACKS;

afterEach(() => {
  dismissNotice(getNotice()?.id ?? 0);
  warnSpy.mockClear();
});

afterAll(() => {
  warnSpy.mockRestore();
});

describe('useRandomQueue', () => {
  it('plays the first random track and exposes the batch as the queue', async () => {
    // Given a loader returning random tracks, with another track playing
    const excludedIds: Array<string | null> = [];
    const played: Track[] = [];
    const { result } = renderHook(() =>
      useRandomQueue('jellyfin', async (excludedTrackId) => {
        excludedIds.push(excludedTrackId);
        return RANDOM_TRACKS;
      }),
    );

    // When random playback starts
    act(() =>
      result.current.start({ currentTrackId: 'playing', play: (track) => played.push(track) }),
    );

    // Then the first track plays from a queue of the whole batch
    await waitFor(() => expect(result.current.tracks).toEqual(RANDOM_TRACKS));
    expect(played.map((track) => track.id)).toEqual(['first']);
    expect(excludedIds).toEqual(['playing']);
  });

  it('ends random mode when cleared', async () => {
    // Given random playback is running
    const { result } = renderHook(() => useRandomQueue('jellyfin', loadRandomTracks));
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));
    await waitFor(() => expect(result.current.tracks).not.toBeNull());

    // When random mode is cleared
    act(() => result.current.clear());

    // Then there is no random queue
    expect(result.current.tracks).toBeNull();
  });

  it('drops the random queue when the scope changes', async () => {
    // Given random playback running for Jellyfin
    const { result, rerender } = renderHook(
      ({ scope }) => useRandomQueue(scope, loadRandomTracks),
      { initialProps: { scope: 'jellyfin' } },
    );
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));
    await waitFor(() => expect(result.current.tracks).not.toBeNull());

    // When the screen switches to another source
    rerender({ scope: 'subsonic' });

    // Then the Jellyfin queue no longer applies
    expect(result.current.tracks).toBeNull();
  });

  it('ignores presses while a batch is loading', async () => {
    // Given a loader that has not resolved yet
    let loadCount = 0;
    let resolveLoad: (tracks: readonly Track[]) => void = () => {};
    const { result } = renderHook(() =>
      useRandomQueue('jellyfin', () => {
        loadCount += 1;
        return new Promise((resolve) => {
          resolveLoad = resolve;
        });
      }),
    );

    // When random playback is requested twice before the first load finishes
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));

    // Then only one load runs and it reports loading until it settles
    expect(loadCount).toBe(1);
    expect(result.current.isLoading).toBe(true);
    await act(async () => resolveLoad(RANDOM_TRACKS));
    expect(result.current.isLoading).toBe(false);
  });

  it('drops an answer that comes after the listener chose something else', async () => {
    // Given a shuffle that is still loading
    let answer: (tracks: readonly Track[]) => void = () => {};
    const played: Track[] = [];
    const { result } = renderHook(() =>
      useRandomQueue('jellyfin', () => new Promise((resolve) => (answer = resolve))),
    );
    act(() => result.current.start({ currentTrackId: null, play: (track) => played.push(track) }));

    // When a song is picked before the answer arrives
    act(() => result.current.clear());
    await act(async () => answer(RANDOM_TRACKS));

    // Then the late songs neither play nor replace the queue
    expect(played).toEqual([]);
    expect(result.current.tracks).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('tells the user when there is no other song to play', async () => {
    // Given a loader that finds nothing
    const { result } = renderHook(() => useRandomQueue('jellyfin', async () => []));

    // When random playback starts
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));

    // Then the user is told there is nothing to play
    await waitFor(() => expect(getNotice()?.title).toBe('No other songs to play'));
  });

  it('tells the user when the random songs could not load', async () => {
    // Given a loader that fails
    const { result } = renderHook(() =>
      useRandomQueue('jellyfin', async () => {
        throw new Error('offline');
      }),
    );

    // When random playback starts
    act(() => result.current.start({ currentTrackId: null, play: () => {} }));

    // Then the failure is surfaced to the user
    await waitFor(() => expect(getNotice()?.title).toBe('Couldn’t shuffle your songs'));
  });
});
