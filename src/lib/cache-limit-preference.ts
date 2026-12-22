import { createPersistedPreference } from './persisted-preference';

const MEGABYTE = 1024 * 1024;

export const DEFAULT_CACHE_LIMIT_BYTES: number = 64 * MEGABYTE;
export const MAX_CACHE_LIMIT_BYTES: number = 1024 * MEGABYTE;
export const CACHE_LIMITS_BYTES: readonly number[] = [
  DEFAULT_CACHE_LIMIT_BYTES,
  256 * MEGABYTE,
  MAX_CACHE_LIMIT_BYTES,
];

const cacheLimitPreference = createPersistedPreference<number | null>({
  key: 'player.cache-limit-bytes',
  fallback: null,
  parse: (stored) =>
    CACHE_LIMITS_BYTES.find((limit) => String(limit) === stored) ?? DEFAULT_CACHE_LIMIT_BYTES,
});

/** Null until the saved choice has loaded, so nothing is evicted on a guess. */
export const getCacheLimitBytes: () => number | null = cacheLimitPreference.get;
export const subscribeToCacheLimit: (listener: () => void) => () => void =
  cacheLimitPreference.subscribe;
export const loadCacheLimit: () => Promise<void> = cacheLimitPreference.load;
export const saveCacheLimit: (limitBytes: number) => Promise<void> = cacheLimitPreference.save;
