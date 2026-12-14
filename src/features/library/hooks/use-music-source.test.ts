import { afterAll, describe, expect, it, spyOn } from 'bun:test';
import { renderHook } from '@testing-library/react';
import type { MusicSource } from '@/features/library/library.types';
import type { Track } from '@/shared/types/track';
import { SortDirection, type SortSelection, TrackSort } from '@/shared/types/track-sort';
import * as activeSourceHook from './use-active-music-source';
import * as trackPagesHook from './use-track-pages';

const TRACK: Track = {
  id: 'track-one',
  uri: 'https://example.com/track-one.mp3',
  title: 'Track One',
  durationMs: 1000,
};
const PAGES = {
  tracks: [TRACK],
  isLoading: false,
  isLoadingMore: true,
  hasMore: true,
  error: null,
  retry: () => {},
  loadMore: () => {},
};
const activeSourceResult = {
  available: ['local', 'jellyfin'] as const satisfies readonly MusicSource[],
  activeSource: 'jellyfin' as const satisfies MusicSource,
  selectSource: () => {},
};
const activeSourceSpy = spyOn(activeSourceHook, 'useActiveMusicSource').mockReturnValue(
  activeSourceResult,
);
const trackPagesSpy = spyOn(trackPagesHook, 'useTrackPages').mockReturnValue(PAGES);

const { useMusicSource } = await import('./use-music-source');

afterAll(() => {
  activeSourceSpy.mockRestore();
  trackPagesSpy.mockRestore();
});

describe('useMusicSource', () => {
  it('composes the active source and its track page state', () => {
    // Given a sort selection and an unfocused library screen
    const sortSelection: SortSelection = {
      sort: TrackSort.Date,
      direction: SortDirection.Descending,
    };

    // When music source state is composed
    const { result } = renderHook(() => useMusicSource(sortSelection, false, ' night '));

    // Then source focus and page inputs are forwarded with their current state
    expect(activeSourceSpy).toHaveBeenCalledWith(false);
    expect(trackPagesSpy).toHaveBeenCalledWith('jellyfin', sortSelection, ' night ');
    expect(result.current).toEqual({ activeSource: 'jellyfin', ...PAGES });
  });
});
