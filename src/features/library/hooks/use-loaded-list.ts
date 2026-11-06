import { useMemo } from 'react';

import { type PagedList, type PageLoader, usePagedList } from './use-paged-list';

export type ListLoader<T> = (signal: AbortSignal) => Promise<readonly T[]>;

/** No page is ever full, so the first load is the whole list and `hasMore` stays false. */
const WHOLE_LIST_PAGE_SIZE = Number.POSITIVE_INFINITY;

/** Loads a list that the server returns in one response, e.g. an album's tracks. */
export function useLoadedList<T>(load: ListLoader<T> | null, errorMessage: string): PagedList<T> {
  const pageLoader = useMemo(
    (): PageLoader<T> | null => (load === null ? null : ({ signal }) => load(signal)),
    [load],
  );
  return usePagedList(pageLoader, { pageSize: WHOLE_LIST_PAGE_SIZE, errorMessage });
}
