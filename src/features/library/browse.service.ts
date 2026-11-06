import * as jellyfinBrowse from '@/features/jellyfin/jellyfin-browse.client';
import * as subsonicBrowse from '@/features/subsonic/subsonic-browse.client';
import { unwrapParseResult } from '@/shared/remote-source/parse-result';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { AlbumSummary, ArtistDetail, ArtistSummary } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import { type RemoteMusicSource, withRemoteConnection } from './remote-connection';

export function fetchAlbumsPage(
  source: RemoteMusicSource,
  page: TrackPage,
): Promise<readonly AlbumSummary[]> {
  return withRemoteConnection(source, {
    jellyfin: async (connection) =>
      unwrapParseResult(await jellyfinBrowse.fetchAlbums(connection, page)),
    subsonic: async (connection) =>
      unwrapParseResult(await subsonicBrowse.fetchAlbums(connection, page)),
  });
}

export function fetchArtistsPage(
  source: RemoteMusicSource,
  page: TrackPage,
): Promise<readonly ArtistSummary[]> {
  return withRemoteConnection(source, {
    jellyfin: async (connection) =>
      unwrapParseResult(await jellyfinBrowse.fetchArtists(connection, page)),
    subsonic: async (connection) =>
      unwrapParseResult(await subsonicBrowse.fetchArtists(connection, page)),
  });
}

export function fetchArtistDetail(
  source: RemoteMusicSource,
  artistId: string,
  signal?: AbortSignal,
): Promise<ArtistDetail> {
  return withRemoteConnection(source, {
    jellyfin: async (connection) =>
      unwrapParseResult(await jellyfinBrowse.fetchArtistDetail(connection, artistId, signal)),
    subsonic: async (connection) =>
      unwrapParseResult(await subsonicBrowse.fetchArtistDetail(connection, artistId, signal)),
  });
}

export function fetchAlbumTracks(
  source: RemoteMusicSource,
  albumId: string,
  signal?: AbortSignal,
): Promise<readonly Track[]> {
  return withRemoteConnection(source, {
    jellyfin: async (connection) =>
      unwrapParseResult(await jellyfinBrowse.fetchAlbumTracks(connection, albumId, signal)),
    subsonic: async (connection) =>
      unwrapParseResult(await subsonicBrowse.fetchAlbumTracks(connection, albumId, signal)),
  });
}
