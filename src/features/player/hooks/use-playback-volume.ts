import { useEffect, useSyncExternalStore } from 'react';

import {
  getNormalizationEnabled,
  loadNormalizationEnabled,
  subscribeToNormalizationPreference,
} from '@/features/player/normalization-preferences';
import { playbackVolume } from '@/features/player/playback-volume.service';

export type PlaybackVolumeOptions = {
  readonly gainDb: number | undefined;
  /** The share of the volume a sleep fade-out leaves, from 1 to 0. */
  readonly fadeFactor: number;
  readonly setVolume: (volume: number) => void;
};

/** Keeps the native volume at the current track's normalized level, faded by the sleep timer. */
export function usePlaybackVolume({ gainDb, fadeFactor, setVolume }: PlaybackVolumeOptions): void {
  const isNormalizing = useSyncExternalStore(
    subscribeToNormalizationPreference,
    getNormalizationEnabled,
    getNormalizationEnabled,
  );

  useEffect(() => {
    void loadNormalizationEnabled().catch((error: unknown) =>
      console.warn('Failed to load volume normalization preference', error),
    );
  }, []);

  useEffect(() => {
    setVolume(playbackVolume({ gainDb, isNormalizing, fadeFactor }));
  }, [fadeFactor, gainDb, isNormalizing, setVolume]);
}
