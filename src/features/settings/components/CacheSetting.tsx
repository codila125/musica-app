import { Button } from '@expo/ui';
import { type ReactElement, useEffect, useState } from 'react';

import {
  clearTrackCache,
  getTrackCacheStats,
  subscribeToTrackCache,
  type TrackCacheStats,
} from '@/lib/track-cache';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { SETTINGS_STYLES } from '@/shared/settings-styles';
import { CacheLimitChoices } from './CacheLimitChoices';

const CACHE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

function formatCacheSize(sizeBytes: number): string {
  let value = sizeBytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < CACHE_SIZE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${unitIndex === 0 ? value : value.toFixed(1)} ${CACHE_SIZE_UNITS[unitIndex]}`;
}

function cacheSummary(stats: TrackCacheStats): string {
  const trackLabel = stats.trackCount === 1 ? 'track' : 'tracks';
  return `${stats.trackCount} ${trackLabel} · ${formatCacheSize(stats.sizeBytes)}`;
}

export function CacheSetting(): ReactElement {
  const [stats, setStats] = useState<TrackCacheStats>(() => getTrackCacheStats());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToTrackCache(() => setStats(getTrackCacheStats()));
  }, []);

  function handleClearCache(): void {
    try {
      clearTrackCache();
      setError(null);
    } catch (caughtError: unknown) {
      console.warn('Failed to clear track cache', caughtError);
      setError('Could not clear cache. Try again.');
    }
  }

  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      <ThemedText type="smallBold">Temporary playback cache</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {cacheSummary(stats)}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Keeps songs prepared on Wi-Fi so they start faster. Choose 256 MB or more to include
        lossless songs.
      </ThemedText>
      <CacheLimitChoices />
      <ThemedHost matchContents style={SETTINGS_STYLES.action}>
        <Button
          variant="filled"
          disabled={stats.trackCount === 0}
          onPress={handleClearCache}
          label="Clear cache"
        />
      </ThemedHost>
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          {error}
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}
