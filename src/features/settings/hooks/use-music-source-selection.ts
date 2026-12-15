import { useCallback } from 'react';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import type { MusicSource } from '@/features/library/library.types';
import type { SourceRadioSelection } from '@/shared/components/SourceRadio';

export type MusicSourceSelection = (source: MusicSource) => SourceRadioSelection;

/** Builds radio selections for the available music sources, remembering the active one. */
export function useMusicSourceSelection(isFocused: boolean): MusicSourceSelection {
  const { available, activeSource, selectSource } = useActiveMusicSource(isFocused);
  return useCallback(
    (source: MusicSource): SourceRadioSelection => ({
      selected: activeSource === source,
      disabled: !available.includes(source),
      onPress: () => selectSource(source),
    }),
    [activeSource, available, selectSource],
  );
}
