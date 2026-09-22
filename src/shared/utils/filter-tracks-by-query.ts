import type { Track } from '@/shared/types/track';

export function filterTracksByQuery(tracks: readonly Track[], query: string): readonly Track[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length === 0) return tracks;

  return tracks.filter((track) => track.title.toLowerCase().includes(normalizedQuery));
}
