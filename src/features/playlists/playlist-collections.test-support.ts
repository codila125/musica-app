import type { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';

type PlaylistCollections = ReturnType<typeof usePlaylistCollections>;

export function makeCollections(overrides: Partial<PlaylistCollections> = {}): PlaylistCollections {
  return {
    playlists: [],
    favoriteIds: [],
    isLoading: false,
    error: null,
    refresh: () => {},
    create: async () => true,
    deletePlaylist: async () => true,
    addTrack: async () => true,
    removeTrack: async () => true,
    setFavorite: async () => true,
    ...overrides,
  };
}
