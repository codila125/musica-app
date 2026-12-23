import { readSecureValue, writeSecureValue } from '@/lib/secure-store';
import type { SortSelection } from '@/shared/types/track-sort';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';
import type { PlaybackMode } from './player.service';

export type PlaybackPreferenceScope = 'online' | 'offline';

export function playbackScopeOf(sourceKey: string | null): PlaybackPreferenceScope {
  return sourceKey === 'offline' ? 'offline' : 'online';
}

export const DEFAULT_SORT_SELECTION: SortSelection = {
  sort: TrackSort.Alphabetical,
  direction: SortDirection.Ascending,
};

function sortKey(scope: PlaybackPreferenceScope): string {
  return `player.sort.${scope}`;
}

function playbackModeKey(scope: PlaybackPreferenceScope): string {
  return `player.playback-mode.${scope}`;
}

function legacyShuffleKey(scope: PlaybackPreferenceScope): string {
  return `player.shuffle.${scope}`;
}

function isSortSelection(value: unknown): value is SortSelection {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.sort === 'string' &&
    Object.values(TrackSort).includes(record.sort as TrackSort) &&
    typeof record.direction === 'string' &&
    Object.values(SortDirection).includes(record.direction as SortDirection)
  );
}

export async function saveSortSelection(
  scope: PlaybackPreferenceScope,
  selection: SortSelection,
): Promise<void> {
  await writeSecureValue(sortKey(scope), JSON.stringify(selection));
}

export async function loadSortSelection(scope: PlaybackPreferenceScope): Promise<SortSelection> {
  const raw = await readSecureValue(sortKey(scope));
  if (raw === null) return DEFAULT_SORT_SELECTION;

  try {
    const parsed: unknown = JSON.parse(raw);
    return isSortSelection(parsed) ? parsed : DEFAULT_SORT_SELECTION;
  } catch (error) {
    console.warn(`Failed to load ${scope} sort preference`, error);
    return DEFAULT_SORT_SELECTION;
  }
}

export async function savePlaybackMode(
  scope: PlaybackPreferenceScope,
  mode: PlaybackMode,
): Promise<void> {
  await writeSecureValue(playbackModeKey(scope), mode);
}

export async function loadPlaybackMode(scope: PlaybackPreferenceScope): Promise<PlaybackMode> {
  const storedMode = await readSecureValue(playbackModeKey(scope));
  const raw = storedMode ?? (await readSecureValue(legacyShuffleKey(scope)));
  if (raw === 'true') return 'shuffle';
  if (raw === 'repeat' || raw === 'shuffle' || raw === 'normal') return raw;
  return 'normal';
}
