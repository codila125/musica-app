import { afterAll, afterEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';

import * as collectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import { dismissNotice, getNotice } from '@/shared/overlays/notice.store';
import { makeTrack } from '@/shared/types/track.test-support';

import { useLibraryTrackActions } from './use-library-track-actions';

const TRACK = makeTrack();
const collectionsSpy = spyOn(collectionsHook, 'usePlaylistCollections');

afterEach(() => {
  dismissNotice(getNotice()?.id ?? 0);
});

afterAll(() => {
  collectionsSpy.mockRestore();
});

describe('useLibraryTrackActions', () => {
  it('offers a server’s playlists and says when a song can’t be added', async () => {
    // Given a server playlist that refuses the song
    const playlists = [{ id: 'playlist-1', name: 'Evening drive', trackCount: 24 }];
    const addTrack = mock(async () => false);
    collectionsSpy.mockReturnValue(makeCollections({ playlists, addTrack }));
    const { result } = renderHook(() => useLibraryTrackActions('jellyfin', true));
    expect(result.current.playlistActions?.playlists).toEqual(playlists);

    // When the song is added
    result.current.playlistActions?.onAddToPlaylist('playlist-1', TRACK);

    // Then the listener is told it did not work
    expect(addTrack).toHaveBeenCalledWith('playlist-1', TRACK.id);
    await waitFor(() => expect(getNotice()?.title).toBe('Couldn’t add this song to the playlist'));
  });

  it('has no downloads or playlists for songs on this phone', () => {
    // Given music that is already on the device
    collectionsSpy.mockReturnValue(makeCollections());

    // When its actions are made
    const { result } = renderHook(() => useLibraryTrackActions('local', true));

    // Then only Favorites is offered
    expect(result.current.playlistActions).toBeUndefined();
    expect(result.current.downloadActions).toBeUndefined();
    expect(result.current.getTrackActions(TRACK).map(({ title }) => title)).toEqual([
      'Add to Favorites',
    ]);
  });

  it('marks a song that is already a favorite', () => {
    // Given a song in Favorites
    collectionsSpy.mockReturnValue(makeCollections({ favoriteIds: [TRACK.id] }));
    const { result } = renderHook(() => useLibraryTrackActions('jellyfin', true));

    // When its actions are made
    const [favorite] = result.current.getTrackActions(TRACK);

    // Then it can be taken out again
    expect(favorite).toMatchObject({ title: 'Remove from Favorites', isSelected: true });
  });
});
