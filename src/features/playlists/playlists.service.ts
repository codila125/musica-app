import type { MusicSource } from '@/features/library/library.types';
import type { Track } from '@/shared/types/track';
import type { PlaylistCollectionRoute } from './playlist.types';

export function orderTracksByIds(
  tracks: readonly Track[],
  trackIds: readonly string[],
): readonly Track[] {
  const tracksById = new Map(tracks.map((track) => [track.id, track]));
  return trackIds.flatMap((trackId) => {
    const track = tracksById.get(trackId);
    return track ? [track] : [];
  });
}

export function parsePlaylistCollectionRoute(parameters: {
  readonly kind?: string;
  readonly source?: string;
  readonly playlistId?: string;
  readonly playlistName?: string;
}): PlaylistCollectionRoute | null {
  if (parameters.kind === 'favorites' && isMusicSource(parameters.source)) {
    return { kind: 'favorites', source: parameters.source };
  }
  if (
    parameters.kind === 'playlist' &&
    (parameters.source === 'jellyfin' || parameters.source === 'subsonic') &&
    parameters.playlistId
  ) {
    return {
      kind: 'playlist',
      source: parameters.source,
      playlistId: parameters.playlistId,
      playlistName: parameters.playlistName,
    };
  }
  return null;
}

function isMusicSource(source: string | undefined): source is MusicSource {
  return source === 'local' || source === 'jellyfin' || source === 'subsonic';
}
