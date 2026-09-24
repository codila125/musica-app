import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import { orderTracksByIds, parsePlaylistCollectionRoute } from './playlists.service';

const FIRST_TRACK: Track = {
  id: 'track-1',
  uri: 'file:///track-1.mp3',
  title: 'First Track',
  durationMs: 60_000,
};
const SECOND_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///track-2.mp3',
  title: 'Second Track',
  durationMs: 60_000,
};

describe('orderTracksByIds', () => {
  it('shows only saved tracks in the order they were added', () => {
    // Given downloaded tracks and a curated playlist containing one missing id

    // When the tracks are resolved for the playlist
    const orderedTracks = orderTracksByIds(
      [FIRST_TRACK, SECOND_TRACK],
      ['track-2', 'removed-track', 'track-1'],
    );

    // Then only available playlist tracks are returned in saved order
    expect(orderedTracks).toEqual([SECOND_TRACK, FIRST_TRACK]);
  });
});

describe('parsePlaylistCollectionRoute', () => {
  it('preserves the playlist name for the collection heading', () => {
    // Given a playlist route with its name in the navigation parameters

    // When the collection route is resolved
    const collection = parsePlaylistCollectionRoute({
      kind: 'playlist',
      source: 'jellyfin',
      playlistId: 'playlist-1',
      playlistName: 'Late night',
    });

    // Then the selected playlist name is available to the screen immediately
    expect(collection).toEqual({
      kind: 'playlist',
      source: 'jellyfin',
      playlistId: 'playlist-1',
      playlistName: 'Late night',
    });
  });

  it('rejects playlist routes without a valid source or playlist id', () => {
    // Given incomplete route parameters from a deep link

    // When the collection route is resolved
    const collection = parsePlaylistCollectionRoute({ kind: 'playlist', source: 'local' });

    // Then no server playlist is opened
    expect(collection).toBeNull();
  });

  it('rejects the removed offline collection route', () => {
    // Given a deep link for the removed Offline Songs collection

    // When the removed route is resolved
    const collection = parsePlaylistCollectionRoute({ kind: 'offline' });

    // Then no playlist collection is opened
    expect(collection).toBeNull();
  });
});
