import { useCallback, useEffect, useRef, useState } from 'react';

export type PageRequest = {
  readonly offset: number;
  readonly limit: number;
  readonly signal: AbortSignal;
};

/** Loads one page; rejects on failure and returns a short page at the end. */
export type PageLoader<T> = (request: PageRequest) => Promise<readonly T[]>;

type PagedListOptions = {
  readonly pageSize: number;
  readonly errorMessage: string;
};

export type PagedList<T> = {
  readonly items: readonly T[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
};

/**
 * Pages through `load`, restarting from the first page whenever `load` changes.
 * A page that settles after a restart is discarded.
 */
export function usePagedList<T>(
  load: PageLoader<T> | null,
  { pageSize, errorMessage }: PagedListOptions,
): PagedList<T> {
  const [items, setItems] = useState<readonly T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const controllerRef = useRef<AbortController | null>(null);
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const loadSequenceRef = useRef(0);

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
          setError(errorMessage);
          finish();
        },
      );
    },
    [errorMessage, load, pageSize],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadToken only triggers a restart on retry.
  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const sequence = ++loadSequenceRef.current;
    offsetRef.current = 0;
    loadingRef.current = false;
    setItems([]);
    setError(null);
    setHasMore(false);
    setIsLoadingMore(false);
    setIsLoading(load !== null);
    fetchPage(sequence, setItems);
    return () => {
      controller.abort();
      loadSequenceRef.current += 1;
    };
  }, [fetchPage, load, reloadToken]);

  const loadMore = useCallback((): void => {
    if (loadingRef.current || !hasMore || load === null) return;
    setIsLoadingMore(true);
    fetchPage(loadSequenceRef.current, (page) => setItems((previous) => [...previous, ...page]));
  }, [fetchPage, hasMore, load]);

  const retry = useCallback((): void => setReloadToken((token) => token + 1), []);

  return { items, isLoading, isLoadingMore, hasMore, error, retry, loadMore };
}
