import { useMemo } from 'react';
import type { MusicSource } from '@/features/library/library.types';
import type { RemoteMusicSource } from '@/features/library/remote-connection';
import { TRACK_PAGE_SIZE, type TrackPage } from '@/shared/remote-source/remote-source.contract';
import { useConnectionRevision } from './use-connection-revision';
import { type PagedList, type PageLoader, usePagedList } from './use-paged-list';

const BROWSE_LOAD_ERROR = 'Could not load your library. Try again.';

export type BrowsePageFetcher<T> = (
  source: RemoteMusicSource,
  page: TrackPage,
) => Promise<readonly T[]>;

type BrowsePagesOptions = {
  readonly source: MusicSource | null;
  readonly query: string;
  readonly isEnabled?: boolean;
};

/** Pages albums or artists from a server source; idle for local files or while disabled. */
export function useBrowsePages<T>(
  fetchPage: BrowsePageFetcher<T>,
  { source, query, isEnabled = true }: BrowsePagesOptions,
): PagedList<T> {
  const revision = useConnectionRevision();
  const normalizedQuery = query.trim();
  // biome-ignore lint/correctness/useExhaustiveDependencies: another server of the same kind has other albums
  const load = useMemo((): PageLoader<T> | null => {
    if (!isEnabled || source === null || source === 'local') return null;
    return ({ offset, limit, signal }) =>
      fetchPage(source, {
        offset,
        limit,
        signal,
        ...(normalizedQuery ? { query: normalizedQuery } : {}),
      });
  }, [fetchPage, isEnabled, normalizedQuery, revision, source]);

  return usePagedList(load, {
    pageSize: TRACK_PAGE_SIZE,
    errorMessage: BROWSE_LOAD_ERROR,
    listKey: `${source}:${revision}`,
  });
}
