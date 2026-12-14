import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as remotePlaylistsService from '@/features/playlists/remote-playlists.service';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

const FIRST_PAGE_TRACK: Track = {
  id: 'track-50',
  uri: 'https://example.com/track-50.mp3',
  title: 'Track 50',
  durationMs: 50_000,
};
const fetchFavoriteTracksPageSpy = spyOn(remotePlaylistsService, 'fetchFavoriteTracksPage');
const { useFavoriteTrackPages } = await import('./use-favorite-track-pages');

function makeTracks(count: number): readonly Track[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `track-${index}`,
    uri: `https://example.com/track-${index}.mp3`,
    title: `Track ${index}`,
    durationMs: index * 1000,
  }));
}

beforeEach(() => {
  fetchFavoriteTracksPageSpy.mockImplementation(async () => []);
});

afterAll(() => {
  fetchFavoriteTracksPageSpy.mockRestore();
});

describe('useFavoriteTrackPages', () => {
  it('loads and appends searched favorite pages in server sort order', async () => {
    // Given a search and a sort selection over more than one page of favorites
    const requests: TrackPage[] = [];
    const sortSelection = {
      sort: TrackSort.Alphabetical,
      direction: SortDirection.Descending,
    } as const;
    fetchFavoriteTracksPageSpy.mockImplementation(async (page) => {
      requests.push(page);
      return page.offset === 0 ? makeTracks(50) : [FIRST_PAGE_TRACK];
    });
    const { result } = renderHook(() =>
      useFavoriteTrackPages({ isFocused: true, query: ' night drive ', sortSelection }),
    );

    // When the next page is requested
    await waitFor(() => expect(result.current.tracks).toHaveLength(50));
    await act(async () => result.current.loadMore());

    // Then pages carry the same search and sort, append, and stop after a short page
    await waitFor(() => expect(result.current.tracks).toHaveLength(51));
    expect(requests).toEqual([
      expect.objectContaining({ offset: 0, limit: 50, query: 'night drive', sort: sortSelection }),
      expect.objectContaining({ offset: 50, limit: 50, query: 'night drive', sort: sortSelection }),
    ]);
    expect(result.current.hasMore).toBe(false);
  });

  it('adjusts the next server offset after a favorite is removed', async () => {
    // Given a loaded full first page that still has another page
    const requests: TrackPage[] = [];
    fetchFavoriteTracksPageSpy.mockImplementation(async (page) => {
      requests.push(page);
      return page.offset === 0 ? makeTracks(50) : [FIRST_PAGE_TRACK];
    });
    const { result } = renderHook(() =>
      useFavoriteTrackPages({
        isFocused: true,
        query: '',
        sortSelection: { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
      }),
    );

    // When one loaded favorite is removed and the user asks for more
    await waitFor(() => expect(result.current.tracks).toHaveLength(50));
    act(() => result.current.removeTrack('track-0'));
    await act(async () => result.current.loadMore());

    // Then the next request fills the gap left by the removed server item
    expect(requests[1]).toMatchObject({ offset: 49, limit: 50 });
    expect(result.current.tracks).toHaveLength(50);
  });
});

describe('incremental Jellyfin playlist loading', () => {
  it('loads another playlist page only when requested', async () => {
    // Given a full first playlist page
    const fetchPlaylistSpy = spyOn(
      remotePlaylistsService,
      'fetchPlaylistTracks',
    ).mockImplementation(async (_source, _id, page) =>
      page?.offset === 0 ? makeTracks(50) : [FIRST_PAGE_TRACK],
    );
    const { result, unmount } = renderHook(() =>
      useFavoriteTrackPages({
        playlistId: 'large',
        isFocused: true,
        query: '',
        sortSelection: { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
      }),
    );
    await waitFor(() => expect(result.current.tracks).toHaveLength(50));
    const initialRequests = fetchPlaylistSpy.mock.calls.length;

    // When the user requests more tracks
    await act(async () => result.current.loadMore());
    await waitFor(() => expect(result.current.tracks).toHaveLength(51));
    unmount();

    // Then opening fetched one page and scrolling appended the second
    expect(initialRequests).toBe(1);
    expect(fetchPlaylistSpy).toHaveBeenLastCalledWith(
      'jellyfin',
      'large',
      expect.objectContaining({ offset: 50, limit: 50 }),
    );
    fetchPlaylistSpy.mockRestore();
  });
});
