import { type ReactElement, useEffect, useState, useSyncExternalStore } from 'react';

import {
  CACHE_LIMITS_BYTES,
  getCacheLimitBytes,
  loadCacheLimit,
  saveCacheLimit,
  subscribeToCacheLimit,
} from '@/lib/cache-limit-preference';
import { SourceRadio } from '@/shared/components/SourceRadio';
import { ThemedText } from '@/shared/components/ThemedText';

const BYTES_PER_MEGABYTE = 1024 * 1024;
const MEGABYTES_PER_GIGABYTE = 1024;

function cacheLimitLabel(limitBytes: number): string {
  const megabytes = limitBytes / BYTES_PER_MEGABYTE;
  return megabytes < MEGABYTES_PER_GIGABYTE
    ? `${megabytes} MB`
    : `${megabytes / MEGABYTES_PER_GIGABYTE} GB`;
}

export function CacheLimitChoices(): ReactElement {
  const current = useSyncExternalStore(
    subscribeToCacheLimit,
    getCacheLimitBytes,
    getCacheLimitBytes,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadCacheLimit().catch((caughtError: unknown) =>
      console.warn('Failed to load cache size', caughtError),
    );
  }, []);

  function handlePressLimit(limitBytes: number): void {
    void saveCacheLimit(limitBytes)
      .then(() => setError(null))
      .catch((caughtError: unknown) => {
        console.warn('Failed to save cache size', caughtError);
        setError('Could not save cache size. Try again.');
      });
  }

  return (
    <>
      {CACHE_LIMITS_BYTES.map((limitBytes) => (
        <SourceRadio
          key={limitBytes}
          label={cacheLimitLabel(limitBytes)}
          selected={current === limitBytes}
          disabled={false}
          onPress={() => handlePressLimit(limitBytes)}
        />
      ))}
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
    </>
  );
}
