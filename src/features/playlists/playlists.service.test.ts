import { describe, expect, it } from 'bun:test';

import { parsePlaylistCollectionRoute } from './playlists.service';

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
