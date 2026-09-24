import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

const playlistSummaries: PlaylistSummary[] = [
  { id: 'playlist-1', name: 'Road trip', trackCount: 1 },
];
const favoriteTracks: Track[] = [
  { id: 'favorite-1', uri: 'https://example.com/one.mp3', title: 'One', durationMs: 1 },
];
const localFavoriteIds = ['local-favorite'];
let loadedSource: string | null = null;
let favorited: { source: string; trackId: string; isFavorite: boolean } | null = null;

mock.module('../remote-playlists.service', () => ({
  fetchPlaylists: async (source: string) => {
    loadedSource = source;
    return playlistSummaries;
  },
  fetchFavoriteTracks: async () => favoriteTracks,
  createPlaylist: async () => true,
  addTrackToPlaylist: async () => true,
  removeTrackFromPlaylist: async () => true,
  setTrackFavorite: async (source: string, trackId: string, isFavorite: boolean) => {
    favorited = { source, trackId, isFavorite };
    return true;
  },
}));

mock.module('../device-collections.store', () => ({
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
  favorited = null;
  localFavoriteIds.splice(0, localFavoriteIds.length, 'local-favorite');
});

describe('usePlaylistCollections', () => {
  it('loads playlists and favorite ids for the active server source', async () => {
    // Given a focused screen using the Subsonic source
    const { result } = renderHook(() => usePlaylistCollections('subsonic'));

    // When the source collections load
    await waitFor(() => expect(result.current.playlists).toEqual(playlistSummaries));

    // Then the source playlists and favorites are available for track actions
    expect(loadedSource).toBe('subsonic');
    expect(result.current.favoriteIds).toEqual(['favorite-1']);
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
});
