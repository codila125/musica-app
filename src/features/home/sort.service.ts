import type { MusicSource } from '@/features/library/library.types';
import type { Track } from '@/shared/types/track';
import { SortDirection, type SortSelection, TrackSort } from '@/shared/types/track-sort';

/** Only Jellyfin sorts songs on the server, and a paged list can't be sorted on the phone. */
export function canSortSongs(source: MusicSource | null): boolean {
  return source === 'jellyfin';
}

export function sortTracks(tracks: readonly Track[], selection: SortSelection): readonly Track[] {
  const direction = selection.direction === SortDirection.Ascending ? 1 : -1;

  return [...tracks].sort((left, right) => {
    const comparison =
      selection.sort === TrackSort.Date
        ? (left.downloadedAt ?? 0) - (right.downloadedAt ?? 0)
        : selection.sort === TrackSort.Length
          ? left.durationMs - right.durationMs
          : left.title.localeCompare(right.title);
    return comparison * direction;
  });
}
