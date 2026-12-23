import type { Track } from '@/shared/types/track';

/**
 * A Subsonic playlist entry is known by its place, so every entry behind a removed one moves up.
 * Returns the place now, or null when that very entry is gone.
 */
export function entryAfterRemovals(entryId: string, removedIds: readonly string[]): string | null {
  let place = Number(entryId);
  for (const removed of removedIds.map(Number)) {
    if (removed === place) return null;
    if (removed < place) place -= 1;
  }
  return String(place);
}

/** The songs of a Subsonic playlist after one entry left, each with its new place. */
export function withoutPlaylistEntry(
  tracks: readonly Track[],
  removedId: string,
): readonly Track[] {
  return tracks.flatMap((track): readonly Track[] => {
    if (track.playlistEntryId === undefined) return [track];
    const playlistEntryId = entryAfterRemovals(track.playlistEntryId, [removedId]);
    if (playlistEntryId === null) return [];
    return [playlistEntryId === track.playlistEntryId ? track : { ...track, playlistEntryId }];
  });
}
