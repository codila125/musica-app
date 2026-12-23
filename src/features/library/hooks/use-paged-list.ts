import { useCallback, useEffect, useRef, useState } from 'react';

import { showNotice } from '@/shared/overlays/notice.store';

type PageRequest = {
  readonly offset: number;
  readonly limit: number;
  readonly signal: AbortSignal;
};

/** Loads one page; rejects on failure and returns a short page at the end. */
export type PageLoader<T> = (request: PageRequest) => Promise<readonly T[]>;

type PagedListOptions = {
  readonly pageSize: number;
  /** The message shown on failure; a function derives it from the error that caused it. */
  readonly errorMessage: string | ((error: unknown) => string);
  /** What is listed, leaving out the search. While it stays the same, a new `load` replaces the items only once its first page is here. */
  readonly listKey?: string;
};

export type PagedList<T> = {
  readonly items: readonly T[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  /** Why the first page is missing. */
  readonly error: string | null;
  /** Whether the last `loadMore` failed. The songs before it stay, and it can be asked again. */
  readonly hasLoadMoreFailed: boolean;
  readonly retry: () => void;
  readonly loadMore: () => void;
  /** Drops the loaded items that match, keeping the next page aligned with the server. */
  readonly removeItems: (shouldRemove: (item: T) => boolean) => void;
};

/**
 * Pages through `load`, restarting from the first page whenever `load` changes.
 * A page that settles after a restart is discarded.
 */
export function usePagedList<T>(
  load: PageLoader<T> | null,
  { pageSize, errorMessage, listKey }: PagedListOptions,
): PagedList<T> {
  const [items, setItems] = useState<readonly T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoadMoreFailed, setHasLoadMoreFailed] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const controllerRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<readonly T[]>([]);
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const loadSequenceRef = useRef(0);
  const shownKeyRef = useRef<string | undefined>(undefined);

  const commitItems = useCallback((next: readonly T[]): void => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const fetchPage = useCallback(
    (sequence: number, onPage: (page: readonly T[]) => void): void => {
      const controller = controllerRef.current;
      if (load === null || controller === null) return;
      loadingRef.current = true;
      const finish = (): void => {
        loadingRef.current = false;
        setIsLoading(false);
        setIsLoadingMore(false);
      };
      load({ offset: offsetRef.current, limit: pageSize, signal: controller.signal }).then(
        (page) => {
          if (loadSequenceRef.current !== sequence) return;
          onPage(page);
          offsetRef.current += page.length;
          setHasMore(page.length === pageSize);
          finish();
        },
        (loadError: unknown) => {
          if (loadSequenceRef.current !== sequence || controller.signal.aborted) return;
          console.warn('Page load failed', loadError);
          if (offsetRef.current === 0) {
            commitItems([]);
            setError(typeof errorMessage === 'function' ? errorMessage(loadError) : errorMessage);
          } else {
            setHasLoadMoreFailed(true);
            showNotice({ glyph: 'error', title: 'Couldn’t load more. Scroll to try again.' });
          }
          finish();
        },
      );
    },
    [commitItems, errorMessage, load, pageSize],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadToken only triggers a restart on retry.
  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const sequence = ++loadSequenceRef.current;
    offsetRef.current = 0;
    loadingRef.current = false;
    const isSameList = load !== null && listKey !== undefined && listKey === shownKeyRef.current;
    shownKeyRef.current = load === null ? undefined : listKey;
    if (!isSameList) commitItems([]);
    setError(null);
    setHasLoadMoreFailed(false);
    setHasMore(false);
    setIsLoadingMore(false);
    setIsLoading(load !== null);
    fetchPage(sequence, commitItems);
    return () => {
      controller.abort();
      loadSequenceRef.current += 1;
    };
  }, [commitItems, fetchPage, listKey, load, reloadToken]);

  const loadMore = useCallback((): void => {
    if (loadingRef.current || !hasMore || load === null) return;
    setIsLoadingMore(true);
    setHasLoadMoreFailed(false);
    fetchPage(loadSequenceRef.current, (page) => commitItems([...itemsRef.current, ...page]));
  }, [commitItems, fetchPage, hasMore, load]);

  const retry = useCallback((): void => setReloadToken((token) => token + 1), []);

  const removeItems = useCallback(
    (shouldRemove: (item: T) => boolean): void => {
      const remaining = itemsRef.current.filter((item) => !shouldRemove(item));
      const removedCount = itemsRef.current.length - remaining.length;
      if (removedCount === 0) return;
      offsetRef.current = Math.max(0, offsetRef.current - removedCount);
      commitItems(remaining);
    },
    [commitItems],
  );

  return {
    items,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    hasLoadMoreFailed,
    retry,
    loadMore,
    removeItems,
  };
}
