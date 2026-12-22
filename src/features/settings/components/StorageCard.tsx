import { type ReactElement, useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { saveSetting } from '@/features/settings/save-setting';
import {
  CACHE_LIMITS_BYTES,
  getCacheLimitBytes,
  loadCacheLimit,
  saveCacheLimit,
  subscribeToCacheLimit,
} from '@/lib/cache-limit-preference';
import {
  clearTrackCache,
  getTrackCacheStats,
  subscribeToTrackCache,
  type TrackCacheStats,
} from '@/lib/track-cache';
import { Button } from '@/shared/components/Button';
import { SegmentedChoice } from '@/shared/components/SegmentedChoice';
import { SettingsCard } from '@/shared/components/SettingsCard';
import { ThemedText } from '@/shared/components/ThemedText';
import { showNotice } from '@/shared/overlays/notice.store';
import { formatSongCount } from '@/shared/utils/format-song-count';

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;
const UNIT_STEP = 1024;

function sizeParts(sizeBytes: number): { readonly value: number; readonly unit: string } {
  let value = sizeBytes;
  let unitIndex = 0;
  while (value >= UNIT_STEP && unitIndex < SIZE_UNITS.length - 1) {
    value /= UNIT_STEP;
    unitIndex += 1;
  }
  return { value, unit: SIZE_UNITS[unitIndex] ?? SIZE_UNITS[0] };
}

function cacheSummary({ trackCount, sizeBytes }: TrackCacheStats): string {
  const { value, unit } = sizeParts(sizeBytes);
  return `${formatSongCount(trackCount)} · ${unit === 'B' ? value : value.toFixed(1)} ${unit}`;
}

const LIMIT_SEGMENTS = CACHE_LIMITS_BYTES.map((limitBytes) => {
  const { value, unit } = sizeParts(limitBytes);
  return { value: limitBytes, label: `${value} ${unit}` };
});

export function StorageCard(): ReactElement {
  const [stats, setStats] = useState<TrackCacheStats>(() => getTrackCacheStats());
  const [isClearing, setIsClearing] = useState(false);
  const limit = useSyncExternalStore(subscribeToCacheLimit, getCacheLimitBytes, getCacheLimitBytes);

  useEffect(() => subscribeToTrackCache(() => setStats(getTrackCacheStats())), []);

  useEffect(() => {
    void loadCacheLimit().catch((error: unknown) =>
      console.warn('Failed to load cache size', error),
    );
  }, []);

  useEffect(() => {
    if (!isClearing) return;
    // Deleting files holds up the app, so the busy button is drawn first.
    const timer = setTimeout(() => {
      try {
        clearTrackCache();
      } catch (error: unknown) {
        console.warn('Failed to clear track cache', error);
        showNotice({ glyph: 'error', title: 'Couldn’t clear the cache', message: 'Try again.' });
      }
      setIsClearing(false);
    });
    return () => clearTimeout(timer);
  }, [isClearing]);

  return (
    <SettingsCard label="Storage">
      <View style={styles.content}>
        <View style={styles.heading}>
          <ThemedText type="name">Playback cache</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {cacheSummary(stats)}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Choose 256 MB or more to include lossless songs.
        </ThemedText>
        <SegmentedChoice
          label="Cache size"
          segments={LIMIT_SEGMENTS}
          selection={limit}
          onSelect={(limitBytes) =>
            void saveSetting('cache size', () => saveCacheLimit(limitBytes))
          }
          style={styles.choice}
        />
        <Button
          variant="plain"
          label={isClearing ? 'Clearing…' : 'Clear cache'}
          isBusy={isClearing}
          isDisabled={stats.trackCount === 0}
          onPress={() => setIsClearing(true)}
        />
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 12,
    paddingBottom: 2,
    gap: 2,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  choice: {
    marginTop: 12,
  },
});
