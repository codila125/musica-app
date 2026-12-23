import { useMemo } from 'react';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { toTracks } from '@/features/library/library.service';
import type { MusicSource } from '@/features/library/library.types';
import {
  createLocalTrackSearch,
  type LocalTrackSearch,
} from '@/features/library/local-track-search';
import { type RemoteMusicSource, withRemoteConnection } from '@/features/library/remote-connection';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { fetchAudioAssets } from '@/lib/media-library';
import { TRACK_PAGE_SIZE, type TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { useConnectionRevision } from './use-connection-revision';
import { type PageLoader, usePagedList } from './use-paged-list';

const PAGE_LOAD_ERROR = 'Could not load tracks. Try again.';

type UseTrackPages = {
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
};

function fetchRemotePage(source: RemoteMusicSource, page: TrackPage): Promise<readonly Track[]> {
  return withRemoteConnection(source, {
    jellyfin: (connection) => jellyfinAdapter.fetchTracks(connection, page),
    subsonic: (connection) => subsonicAdapter.fetchTracks(connection, page),
  });
}

/** Pages local files, scanning all of them when a query is set; one scan serves every page of a search. */
function createLocalLoader(query: string): PageLoader<Track> {
  const search: LocalTrackSearch | null = query ? createLocalTrackSearch(query) : null;
  return async ({ offset, limit, signal }) => {
    if (search === null) return toTracks(await fetchAudioAssets({ offset, limit }));
    return search.page(offset, limit, () => !signal.aborted);
  };
}

/**
 * Loads a source's tracks one page at a time. `loadMore` appends the next page;
 * `hasMore` is false once a short page comes back. Changing the source, sort or
 * query restarts from the first page.
 */
export function useTrackPages(
  activeSource: MusicSource | null,
  sortSelection?: SortSelection,
  query = '',
): UseTrackPages {
  const revision = useConnectionRevision();
  const serverSort = activeSource === 'jellyfin' ? sortSelection : undefined;
  const serverSortType = serverSort?.sort;
  const serverSortDirection = serverSort?.direction;
  const normalizedQuery = query.trim();

  // biome-ignore lint/correctness/useExhaustiveDependencies: another server of the same kind has other songs
  const load = useMemo((): PageLoader<Track> | null => {
    if (activeSource === null) return null;
    if (activeSource === 'local') return createLocalLoader(normalizedQuery.toLowerCase());
    const sort =
      serverSortType === undefined || serverSortDirection === undefined
        ? undefined
        : { sort: serverSortType, direction: serverSortDirection };
    return ({ offset, limit, signal }) =>
      fetchRemotePage(activeSource, {
        offset,
        limit,
        signal,
        ...(normalizedQuery ? { query: normalizedQuery } : {}),
        ...(sort ? { sort } : {}),
      });
  }, [activeSource, normalizedQuery, revision, serverSortDirection, serverSortType]);

  const { items, ...pages } = usePagedList(load, {
    pageSize: TRACK_PAGE_SIZE,
    errorMessage: PAGE_LOAD_ERROR,
    listKey: [activeSource, revision, serverSortType, serverSortDirection].join(':'),
  });
  return { tracks: items, ...pages };
}
