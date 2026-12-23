import { afterEach, describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { PlaylistSummary } from '@/shared/types/playlist';

const playlistSummaries: PlaylistSummary[] = [
  { id: 'playlist-1', name: 'Road trip', trackCount: 1 },
];
const favoriteIds = ['favorite-1'];
const localFavoriteIds = ['local-favorite'];
let loadedSource: string | null = null;
let playlistFetchCount = 0;
let favoriteFetchCount = 0;
let favoriteAnswer: Promise<void> = Promise.resolve();
let favorited: { source: string; trackId: string; isFavorite: boolean } | null = null;
let deletedPlaylist: { source: string; playlistId: string } | null = null;

await mockModuleForFile('@/features/playlists/remote-playlists.service', () => ({
  fetchPlaylists: async (source: string) => {
    loadedSource = source;
    playlistFetchCount += 1;
    return playlistSummaries;
  },
  fetchFavoriteTrackIds: async () => {
    favoriteFetchCount += 1;
    await favoriteAnswer;
    return favoriteIds;
  },
  createPlaylist: async () => true,
  deletePlaylist: async (source: string, playlistId: string) => {
    deletedPlaylist = { source, playlistId };
    return true;
  },
  addTrackToPlaylist: async () => true,
  removeTrackFromPlaylist: async () => true,
  setTrackFavorite: async (source: string, trackId: string, isFavorite: boolean) => {
    favorited = { source, trackId, isFavorite };
    return true;
  },
}));

await mockModuleForFile('@/features/playlists/device-collections.store', () => ({
  getLocalFavoriteIds: () => localFavoriteIds,
  setLocalFavoriteMembership: (trackId: string, include: boolean) => {
    const nextIds = include
      ? [...new Set([...localFavoriteIds, trackId])]
      : localFavoriteIds.filter((id) => id !== trackId);
    localFavoriteIds.splice(0, localFavoriteIds.length, ...nextIds);
  },
}));

const { usePlaylistCollections } = await import('./use-playlist-collections');

afterEach(() => {
  loadedSource = null;
  playlistFetchCount = 0;
  favoriteFetchCount = 0;
  favoriteAnswer = Promise.resolve();
  favorited = null;
  deletedPlaylist = null;
  localFavoriteIds.splice(0, localFavoriteIds.length, 'local-favorite');
});

describe('usePlaylistCollections', () => {
  it('skips playlist summaries when a collection screen does not need them', async () => {
    // Given a screen that needs favorite status but not the playlist list
    const { result } = renderHook(() =>
      usePlaylistCollections('jellyfin', true, { includePlaylists: false }),
    );

    // When favorite ids are loaded
    await waitFor(() => expect(result.current.favoriteIds).toEqual(['favorite-1']));

    // Then playlist summaries are not requested
    expect(playlistFetchCount).toBe(0);
    expect(result.current.playlists).toEqual([]);
  });

  it('loads playlists and favorite ids for the active server source', async () => {
    // Given a focused screen using the Subsonic source
    const { result } = renderHook(() => usePlaylistCollections('subsonic'));

    // When the source collections load
    await waitFor(() => expect(result.current.playlists).toEqual(playlistSummaries));

    // Then the source playlists and favorites are available for track actions
    expect(loadedSource).toBe('subsonic');
    expect(result.current.favoriteIds).toEqual(['favorite-1']);
  });

  it('does not reload favorite ids after creating a playlist', async () => {
    // Given a loaded remote collection list and favorite ids
    const { result } = renderHook(() => usePlaylistCollections('jellyfin'));
    await waitFor(() => expect(result.current.favoriteIds).toEqual(['favorite-1']));

    // When a playlist is created
    await act(async () => result.current.create('New playlist'));

    // Then only the playlist list is refreshed
    expect(playlistFetchCount).toBe(2);
    expect(favoriteFetchCount).toBe(1);
  });

  it('removes a playlist from the list after server deletion succeeds', async () => {
    // Given one playlist is loaded from Jellyfin
    const { result } = renderHook(() => usePlaylistCollections('jellyfin'));
    await waitFor(() => expect(result.current.playlists).toEqual(playlistSummaries));

    // When that playlist is deleted
    await act(async () => result.current.deletePlaylist('playlist-1'));

    // Then it is removed from the list after the server confirms deletion
    expect(deletedPlaylist).toEqual({ source: 'jellyfin', playlistId: 'playlist-1' });
    expect(result.current.playlists).toEqual([]);
  });

  it('updates a local favorite on-device without contacting a server', async () => {
    // Given the active source is local music
    const { result } = renderHook(() => usePlaylistCollections('local'));

    // When an unstarred local track is favorited
    await waitFor(() => expect(result.current.favoriteIds).toEqual(['local-favorite']));
    await act(async () => result.current.setFavorite('another-local-track', true));

    // Then the favorite is saved in the on-device collection
    expect(result.current.favoriteIds).toEqual(['local-favorite', 'another-local-track']);
    expect(loadedSource).toBeNull();
  });

  it('updates a favorite on the active remote source', async () => {
    // Given a selected Jellyfin source and its loaded collections
    const { result } = renderHook(() => usePlaylistCollections('jellyfin'));
    await waitFor(() => expect(result.current.playlists).toEqual(playlistSummaries));

    // When a server favorite is removed
    await act(async () => result.current.setFavorite('favorite-1', false));

    // Then the unstar request targets Jellyfin and the selected track
    expect(favorited).toEqual({ source: 'jellyfin', trackId: 'favorite-1', isFavorite: false });
  });

  it('keeps a heart that was pressed while the favorites were loading', async () => {
    // Given favorites that are still on their way
    let answer: () => void = () => {};
    favoriteAnswer = new Promise((resolve) => {
      answer = resolve;
    });
    const { result } = renderHook(() => usePlaylistCollections('jellyfin'));

    // When a heart is pressed before they arrive
    await act(async () => {
      await result.current.setFavorite('new-song', true);
    });
    await act(async () => answer());

    // Then both the loaded ones and the new one are favorites
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.favoriteIds).toEqual(['favorite-1', 'new-song']);
  });
});
