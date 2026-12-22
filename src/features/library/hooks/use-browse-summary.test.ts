import { describe, expect, it, mock, spyOn } from 'bun:test';
import { waitFor } from '@testing-library/react';

import { renderHookAct } from '@/lib/react.test-support';
import type { ArtistSummary } from '@/shared/types/library-browse';

import { useBrowseSummary } from './use-browse-summary';

const TARGET = { source: 'jellyfin', id: 'artist-2', name: 'Nina' } as const;
const NAMESAKES: readonly ArtistSummary[] = [
  { id: 'artist-1', name: 'Nina' },
  { id: 'artist-2', name: 'Nina', artworkUrl: 'https://jf/nina.jpg' },
];

describe('useBrowseSummary', () => {
  it('finds the opened artist among others of the same name', async () => {
    // Given a server that lists two artists with the name
    const fetchPage = mock(async () => NAMESAKES);

    // When the second one is opened
    const { result } = await renderHookAct(() => useBrowseSummary(TARGET, fetchPage));

    // Then its own listing is used
    await waitFor(() => expect(result.current.summary?.artworkUrl).toBe('https://jf/nina.jpg'));
  });

  it('has nothing when the server does not list the artist', async () => {
    // Given a server whose search finds nothing
    const fetchPage = mock(async () => []);

    // When the artist is opened
    const { result } = await renderHookAct(() => useBrowseSummary(TARGET, fetchPage));

    // Then the page goes without
    await waitFor(() => expect(result.current).toEqual({ summary: null, isLoading: false }));
  });

  it('has nothing when the search fails', async () => {
    // Given a server that can't be reached
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});
    const fetchPage = mock(async () => Promise.reject(new Error('offline')));

    // When the artist is opened
    const { result } = await renderHookAct(() => useBrowseSummary(TARGET, fetchPage));

    // Then the page goes without, and the reason is logged
    await waitFor(() => expect(result.current).toEqual({ summary: null, isLoading: false }));
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('does not search without a name', async () => {
    // Given a route that carried no name
    const fetchPage = mock(async () => NAMESAKES);

    // When the artist is opened
    await renderHookAct(() => useBrowseSummary({ ...TARGET, name: '' }, fetchPage));

    // Then the whole library is not listed
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
