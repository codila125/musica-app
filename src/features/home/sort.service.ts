import type { MusicSource } from '@/features/library/library.types';
import type { SortSelection } from '@/shared/types/track-sort';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

export type { SortSelection };
export { SortDirection, TrackSort };

export const SORT_OPTIONS = [
  {
    selection: { sort: TrackSort.Date, direction: SortDirection.Ascending },
    label: 'Date',
  },
  {
    selection: { sort: TrackSort.Date, direction: SortDirection.Descending },
    label: 'Date',
  },
  {
    selection: { sort: TrackSort.Length, direction: SortDirection.Ascending },
    label: 'Length',
  },
  {
    selection: { sort: TrackSort.Length, direction: SortDirection.Descending },
    label: 'Length',
  },
  {
    selection: { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
    label: 'Alphabetical',
  },
  {
    selection: { sort: TrackSort.Alphabetical, direction: SortDirection.Descending },
    label: 'Alphabetical',
  },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number];

const SERVER_SUPPORTED_SORTS: Readonly<Record<MusicSource, readonly TrackSort[]>> = {
  local: [],
  jellyfin: [TrackSort.Date, TrackSort.Length, TrackSort.Alphabetical],
  subsonic: [],
};

export function getSortOptions(source: MusicSource | null): readonly SortOption[] {
  if (source === null) return [];
  const supportedSorts = SERVER_SUPPORTED_SORTS[source];
  return SORT_OPTIONS.filter((option) => supportedSorts.includes(option.selection.sort));
}
