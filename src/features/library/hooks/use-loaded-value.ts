import { useMemo } from 'react';

import { type ListLoader, useLoadedList } from './use-loaded-list';

export type ValueLoader<T> = (signal: AbortSignal) => Promise<T>;

export type LoadedValue<T> = {
  readonly value: T | null;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly retry: () => void;
};

/** Loads one value, e.g. an artist page, with the same restart and retry rules as a list. */
export function useLoadedValue<T>(
  load: ValueLoader<T> | null,
  errorMessage: string,
): LoadedValue<T> {
  const listLoader = useMemo(
    (): ListLoader<T> | null => (load === null ? null : async (signal) => [await load(signal)]),
    [load],
  );
  const { items, isLoading, error, retry } = useLoadedList(listLoader, errorMessage);
  return { value: items[0] ?? null, isLoading, error, retry };
}
