import { describe, expect, it, mock } from 'bun:test';
import { renderHook } from '@testing-library/react';
import type { MusicSource } from '@/features/library/library.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

const selectSource = mock((_source: MusicSource) => {});
const available: readonly MusicSource[] = ['local', 'jellyfin'];
const activeSource: MusicSource | null = 'jellyfin';

await mockModuleForFile('@/features/library/hooks/use-active-music-source', () => ({
  useActiveMusicSource: (): {
    readonly available: readonly MusicSource[];
    readonly activeSource: MusicSource | null;
    readonly selectSource: (source: MusicSource) => void;
  } => ({ available, activeSource, selectSource }),
}));

const { useMusicSourceSelection } = await import('./use-music-source-selection');

describe('useMusicSourceSelection', () => {
  it('marks the configured active source as selected', () => {
    // Given Jellyfin is the active, available source

    // When the source selection for Jellyfin is built
    const { result } = renderHook(() => useMusicSourceSelection(true));
    const selection = result.current('jellyfin');

    // Then it is selected and enabled
    expect(selection.selected).toBe(true);
    expect(selection.disabled).toBe(false);
  });

  it('selects the source when its radio is pressed', () => {
    // Given an available local source

    // When its selection is pressed
    selectSource.mockClear();
    const { result } = renderHook(() => useMusicSourceSelection(true));
    result.current('local').onPress();

    // Then that source is chosen
    expect(selectSource).toHaveBeenCalledWith('local');
  });

  it('disables a source the library does not offer', () => {
    // Given Subsonic is not available

    // When its selection is built
    const { result } = renderHook(() => useMusicSourceSelection(true));
    const selection = result.current('subsonic');

    // Then the radio is disabled
    expect(selection.selected).toBe(false);
    expect(selection.disabled).toBe(true);
  });
});
