import { describe, expect, it } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';
import type { RemoteMusicSource } from '@/features/library/remote-connection';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import { type BrowsePageFetcher, useBrowsePages } from './use-browse-pages';

type Request = { readonly source: RemoteMusicSource; readonly page: TrackPage };

/** Built once per test: a fetcher made inside the render callback would restart the load on every render. */
function makeFetcher(requests: Request[]): BrowsePageFetcher<string> {
  return async (source, page) => {
    requests.push({ source, page });
    return [`${source}:${page.query ?? ''}`];
  };
}

describe('useBrowsePages', () => {
  it('loads the first page from the server source', async () => {
    // Given a fetcher for a Subsonic source
    const requests: Request[] = [];
    const fetchPage = makeFetcher(requests);

    // When the pages are read with a search query
    const { result } = renderHook(() =>
      useBrowsePages(fetchPage, { source: 'subsonic', query: ' blue ' }),
    );

    // Then the first page is requested from Subsonic with the trimmed query
    await waitFor(() => expect(result.current.items).toEqual(['subsonic:blue']));
    expect(requests[0]?.page.offset).toBe(0);
  });

  it('stays idle for local files', () => {
    // Given a fetcher and the local source
    const requests: Request[] = [];
    const fetchPage = makeFetcher(requests);

    // When the pages are read
    const { result } = renderHook(() => useBrowsePages(fetchPage, { source: 'local', query: '' }));

    // Then nothing is requested
    expect(result.current.isLoading).toBe(false);
    expect(requests).toEqual([]);
  });

  it('stays idle while disabled', () => {
    // Given a fetcher for a Jellyfin source that is not on screen
    const requests: Request[] = [];
    const fetchPage = makeFetcher(requests);

    // When the pages are read while disabled
    renderHook(() =>
      useBrowsePages(fetchPage, { source: 'jellyfin', query: '', isEnabled: false }),
    );

    // Then nothing is requested
    expect(requests).toEqual([]);
  });
});
