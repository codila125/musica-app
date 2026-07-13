import type { MusicSource } from './library.types';

const SOURCE_ORDER: readonly MusicSource[] = ['local', 'jellyfin', 'subsonic'];

export const SOURCE_LABEL: Readonly<Record<MusicSource, string>> = {
  local: 'Local',
  jellyfin: 'Jellyfin',
  subsonic: 'Subsonic',
};

export function isMusicSource(value: unknown): value is MusicSource {
  return typeof value === 'string' && SOURCE_ORDER.includes(value as MusicSource);
}

export function buildAvailableSources(
  flags: Readonly<Record<MusicSource, boolean>>,
): readonly MusicSource[] {
  return SOURCE_ORDER.filter((source) => flags[source]);
}

export function resolveActiveSource(
  available: readonly MusicSource[],
  persisted: MusicSource | null,
): MusicSource | null {
  if (persisted !== null && available.includes(persisted)) {
    return persisted;
  }
  return available[0] ?? null;
}
