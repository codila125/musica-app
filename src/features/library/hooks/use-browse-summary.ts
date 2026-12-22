import { useMemo } from 'react';

import type { BrowseTarget } from '@/features/library/browse-target';
import type { RemoteMusicSource } from '@/features/library/remote-connection';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';

import { useLoadedValue, type ValueLoader } from './use-loaded-value';

/** Enough to find the one asked for among others of the same name. */
const SEARCH_LIMIT = 50;

type BrowseSummary<T> = { readonly summary: T | null; readonly isLoading: boolean };

/**
 * What the server lists about an opened album or artist besides its songs, such
 * as the year or portrait. Null when it can't be found; the page works without it.
 */
export function useBrowseSummary<T extends { readonly id: string }>(
  target: BrowseTarget | null,
  fetchPage: (source: RemoteMusicSource, page: TrackPage) => Promise<readonly T[]>,
): BrowseSummary<T> {
  const source = target?.source ?? null;
  const id = target?.id ?? null;
  const name = target?.name ?? '';
  const load = useMemo((): ValueLoader<T | null> | null => {
    if (source === null || id === null || name === '') return null;
    return async (signal) => {
      const page = { offset: 0, limit: SEARCH_LIMIT, query: name, signal };
      const found = await fetchPage(source, page);
      return found.find((summary) => summary.id === id) ?? null;
    };
  }, [fetchPage, id, name, source]);
  const { value, isLoading } = useLoadedValue(load, 'Could not load the details of this page.');
  return { summary: value, isLoading };
}
