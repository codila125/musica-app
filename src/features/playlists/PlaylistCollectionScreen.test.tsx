import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as downloadsHook from '@/features/offline/hooks/use-downloads';
import { PlayerProvider } from '@/features/player/player-provider';
import type { Track } from '@/shared/types/track';
import * as playlistCollectionsHook from './hooks/use-playlist-collections';
import * as remotePlaylistsService from './remote-playlists.service';

const FIRST_TRACK: Track = {
  id: 'track-1',
  uri: 'file:///track-1.mp3',
  title: 'First Track',
  durationMs: 60_000,
};
const DOWNLOADED_TRACKS: readonly Track[] = [FIRST_TRACK];
type CollectionsState = ReturnType<typeof playlistCollectionsHook.usePlaylistCollections>;

function makeCollectionsState(overrides: Partial<CollectionsState> = {}): CollectionsState {
  return {
    playlists: [],
    favoriteIds: [],
    isLoading: false,
    error: null,
    refresh: () => {},
    create: async () => false,
    addTrack: async () => false,
    removeTrack: async () => true,
    setFavorite: async () => true,
    ...overrides,
  };
}

const downloadsSpy = spyOn(downloadsHook, 'useDownloads');
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections');
const fetchPlaylistTracksSpy = spyOn(remotePlaylistsService, 'fetchPlaylistTracks');
const { PlaylistCollectionScreen } = await import('./PlaylistCollectionScreen');

beforeEach(() => {
  downloadsSpy.mockImplementation(() => ({
    downloadedTracks: DOWNLOADED_TRACKS,
    isDownloaded: () => true,
    isDownloading: () => false,
    download: () => {},
    remove: () => {},
  }));
  collectionsSpy.mockImplementation(() => makeCollectionsState());
  fetchPlaylistTracksSpy.mockImplementation(async () => []);
});

afterAll(() => {
  collectionsSpy.mockRestore();
  fetchPlaylistTracksSpy.mockRestore();
});

describe('PlaylistCollectionScreen', () => {
  it('shows the selected playlist name as the page title', async () => {
    // Given the selected server playlist name in its navigation route

    // When that playlist is opened
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{
            kind: 'playlist',
            source: 'jellyfin',
            playlistId: 'playlist-1',
            playlistName: 'Evening mix',
          }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );

    // Then its name replaces the generic Playlist title
    await waitFor(() => expect(screen.getByText('Evening mix')).toBeTruthy());
  });

  it('keeps duplicate playlist entries when one occurrence is removed', async () => {
    // Given two entries for the same song in a server playlist
    const firstEntry = { ...FIRST_TRACK, playlistEntryId: 'entry-1' };
    const secondEntry = { ...FIRST_TRACK, playlistEntryId: 'entry-2' };
    let removedEntryId = '';
    fetchPlaylistTracksSpy.mockResolvedValue([firstEntry, secondEntry]);
    collectionsSpy.mockImplementation(() =>
      makeCollectionsState({
        removeTrack: async (_playlistId, entryId) => {
          removedEntryId = entryId;
          return true;
        },
      }),
    );

    // When the first occurrence is removed
    const consoleErrorSpy = spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <PlayerProvider>
          <PlaylistCollectionScreen
            collection={{ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' }}
            onBack={() => {}}
          />
        </PlayerProvider>,
      );
      await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(2));
      expect(
        consoleErrorSpy.mock.calls.some(([message]) => String(message).includes('same key')),
      ).toBe(false);
    } finally {
      consoleErrorSpy.mockRestore();
    }
    const firstEntryMenu = screen.getAllByTestId('track-actions-track-1')[0];
    fireEvent.click(within(firstEntryMenu).getByLabelText('Actions for First Track'));
    fireEvent.click(within(firstEntryMenu).getByText('Remove from Playlist'));

    // Then only the selected occurrence is removed
    await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(1));
    expect(removedEntryId).toBe('entry-1');
  });
});
