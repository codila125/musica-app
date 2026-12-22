import { useCallback } from 'react';
import {
  type PagedList,
  type PageLoader,
  usePagedList,
} from '@/features/library/hooks/use-paged-list';
import {
  fetchFavoriteTracksPage,
  fetchPlaylistTracks,
} from '@/features/playlists/remote-playlists.service';
import { TRACK_PAGE_SIZE } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

type FavoriteTrackPagesOptions = {
  readonly playlistId?: string;
  readonly isFocused: boolean;
  readonly query: string;
  readonly sortSelection: SortSelection;
};

type FavoriteTrackPages = Omit<PagedList<Track>, 'items' | 'removeItems'> & {
  readonly tracks: readonly Track[];
  readonly removeTrack: (trackId: string) => void;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load this collection.';
}

export function useFavoriteTrackPages({
  playlistId,
  isFocused,
  query,
  sortSelection,
}: FavoriteTrackPagesOptions): FavoriteTrackPages {
  const normalizedQuery = query.trim();
  const { sort, direction } = sortSelection;
  const load = useCallback<PageLoader<Track>>(
    ({ offset, limit, signal }) => {
      const page = {
        offset,
        limit,
        signal,
        ...(normalizedQuery ? { query: normalizedQuery } : {}),
        sort: { sort, direction },
      };
      return playlistId === undefined
        ? fetchFavoriteTracksPage(page)
        : fetchPlaylistTracks('jellyfin', playlistId, page);
    },
    [direction, normalizedQuery, playlistId, sort],
  );
  const { items, removeItems, ...pages } = usePagedList(isFocused ? load : null, {
    pageSize: TRACK_PAGE_SIZE,
    errorMessage,
    listKey: [playlistId, sort, direction].join(':'),
  });
  const removeTrack = useCallback(
    (trackId: string): void =>
      removeItems((track) => (playlistId ? track.playlistEntryId : track.id) === trackId),
    [playlistId, removeItems],
  );

  return { ...pages, tracks: items, removeTrack };
}
