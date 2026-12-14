import type { MusicSource } from '@/features/library/library.types';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

export type { SortSelection };
export { SortDirection, TrackSort };

export type SortOption = {
  readonly selection: SortSelection;
  readonly label: string;
};

export const SORT_OPTIONS: readonly SortOption[] = [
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
];

export function getSortSelectionLabel(selection: SortSelection): string {
  if (selection.sort === TrackSort.Alphabetical) {
    return selection.direction === SortDirection.Ascending ? 'A–Z' : 'Z–A';
  }
  if (selection.sort === TrackSort.Length) {
    return selection.direction === SortDirection.Ascending ? 'Shortest first' : 'Longest first';
  }
  return selection.direction === SortDirection.Ascending ? 'Oldest first' : 'Newest first';
}

export function isSameSortSelection(left: SortSelection, right: SortSelection): boolean {
  return left.sort === right.sort && left.direction === right.direction;
}

export function getSortMenuLabel(options: readonly SortOption[], selection: SortSelection): string {
  return options.length > 0
    ? `Sort tracks, currently ${getSortSelectionLabel(selection)}`
    : 'View options';
}

export function getSortOptionLabel(option: SortOption, dateLabel: string): string {
  const sortLabel =
    option.selection.sort === TrackSort.Date
      ? dateLabel
      : option.selection.sort === TrackSort.Length
        ? 'Duration'
        : 'Title';
  return `${sortLabel} · ${getSortSelectionLabel(option.selection)}`;
}

const SERVER_SUPPORTED_SORTS: Readonly<Record<MusicSource, readonly TrackSort[]>> = {
  local: [],
  jellyfin: [TrackSort.Date, TrackSort.Length, TrackSort.Alphabetical],
  subsonic: [],
};

const OFFLINE_SUPPORTED_SORTS: readonly TrackSort[] = [
  TrackSort.Date,
  TrackSort.Length,
  TrackSort.Alphabetical,
];

export function getSortOptions(source: MusicSource | null): readonly SortOption[] {
  if (source === null) return [];
  const supportedSorts = SERVER_SUPPORTED_SORTS[source];
  return SORT_OPTIONS.filter((option) => supportedSorts.includes(option.selection.sort));
}

export function getOfflineSortOptions(): readonly SortOption[] {
  return SORT_OPTIONS.filter((option) => OFFLINE_SUPPORTED_SORTS.includes(option.selection.sort));
}

export function sortTracks(tracks: readonly Track[], selection: SortSelection): readonly Track[] {
  const direction = selection.direction === SortDirection.Ascending ? 1 : -1;

  return [...tracks].sort((left, right) => {
    const comparison =
      selection.sort === TrackSort.Date
        ? (left.downloadedAt ?? 0) - (right.downloadedAt ?? 0)
        : selection.sort === TrackSort.Length
          ? left.durationMs - right.durationMs
          : selection.sort === TrackSort.Alphabetical
            ? left.title.localeCompare(right.title)
            : 0;
    return comparison * direction;
  });
}
