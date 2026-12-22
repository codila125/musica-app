import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as activeSourceHook from '@/features/library/hooks/use-active-music-source';
import type { MusicSource } from '@/features/library/library.types';
import type { PlaylistSummary } from '@/shared/types/playlist';

import * as collectionsHook from './hooks/use-playlist-collections';
import { PlaylistsScreen } from './PlaylistsScreen';
import { makeCollections } from './playlist-collections.test-support';

const NOTHING = (): void => {};
const ROAD_TRIP: PlaylistSummary = { id: 'road-trip', name: 'Road trip', trackCount: 3 };

const activeSourceSpy = spyOn(activeSourceHook, 'useActiveMusicSource');
const collectionsSpy = spyOn(collectionsHook, 'usePlaylistCollections');

function activateSource(activeSource: MusicSource | null): void {
  activeSourceSpy.mockReturnValue({
    available: ['local', 'jellyfin'],
    activeSource,
    selectSource: NOTHING,
  });
}

function answerWith(overrides: Parameters<typeof makeCollections>[0]): void {
  collectionsSpy.mockReturnValue(
    makeCollections({ playlists: [ROAD_TRIP], favoriteIds: ['track-1'], ...overrides }),
  );
}

function openDeleteQuestion(): void {
  fireEvent.click(screen.getByLabelText('Actions for playlist Road trip'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete playlist' }));
}

beforeEach(() => {
  activateSource('jellyfin');
  answerWith({});
});

afterAll(() => {
  activeSourceSpy.mockRestore();
  collectionsSpy.mockRestore();
});

describe('PlaylistsScreen', () => {
  it('renders only the first playlist window', () => {
    // Given a server with many playlists
    const playlists = Array.from({ length: 100 }, (_, index) => ({
      id: `playlist-${index}`,
      name: `Playlist ${index}`,
      trackCount: index,
    }));
    answerWith({ playlists });

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // Then distant rows are left unmounted until they enter the list window
    expect(screen.getByTestId('playlist-collection-playlist-0')).toBeTruthy();
    expect(screen.queryByTestId('playlist-collection-playlist-99')).toBeNull();
  });

  it('shows Favorites before the server’s playlists', () => {
    // Given one favorite and one playlist

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // Then Favorites comes first, each with its size
    const rows = screen.getAllByTestId(/^playlist-collection-/);
    expect(rows.map((row) => row.textContent)).toEqual(['Favorites1 song', 'Road trip3 songs']);
  });

  it('leaves the size of Favorites out while it is loading', () => {
    // Given a server that has not answered yet
    answerWith({ playlists: [], favoriteIds: [], isLoading: true });

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // Then no size is claimed and the list shows it is loading
    expect(screen.queryByText('0 songs')).toBeNull();
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText('Make your first playlist')).toBeNull();
  });

  it('opens a playlist of the active source', () => {
    // Given a playlist from Jellyfin
    const handleOpen = mock();
    render(<PlaylistsScreen onOpenCollection={handleOpen} />);

    // When it is pressed
    fireEvent.click(screen.getByTestId('playlist-collection-road-trip'));

    // Then its id, source and name are passed on
    expect(handleOpen).toHaveBeenCalledWith({
      kind: 'playlist',
      source: 'jellyfin',
      playlistId: 'road-trip',
      playlistName: 'Road trip',
    });
  });

  it('opens Favorites of the active source', () => {
    // Given the active source is Jellyfin
    const handleOpen = mock();
    render(<PlaylistsScreen onOpenCollection={handleOpen} />);

    // When Favorites is pressed
    fireEvent.click(screen.getByTestId('playlist-collection-favorites'));

    // Then its source is passed on
    expect(handleOpen).toHaveBeenCalledWith({ kind: 'favorites', source: 'jellyfin' });
  });

  it('offers no new playlists for songs on this phone', () => {
    // Given music from the phone itself
    activateSource('local');
    answerWith({ playlists: [] });

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // Then it says where playlists come from instead
    expect(screen.queryByTestId('create-playlist-button')).toBeNull();
    expect(screen.getByText(/Playlists live on your server/)).toBeTruthy();
  });

  it('makes the first playlist from the hint in the empty list', async () => {
    // Given a server without playlists
    const handleCreate = mock(async () => true);
    answerWith({ playlists: [], create: handleCreate });
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // When the hint is pressed and a name is given
    fireEvent.click(screen.getByText('Make your first playlist'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Late night' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    });

    // Then the playlist is made and the sheet closes
    expect(screen.queryAllByLabelText('Name')).toHaveLength(0);
    expect(handleCreate).toHaveBeenCalledWith('Late night');
  });

  it('keeps a failed creation inside its sheet', async () => {
    // Given a server that refuses new playlists
    answerWith({ create: async () => false, error: null });
    const { rerender } = render(<PlaylistsScreen onOpenCollection={NOTHING} />);
    fireEvent.click(screen.getByTestId('create-playlist-button'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Late night' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    });

    // When the hook reports that failure and the sheet is closed
    answerWith({ error: 'Server returned 500' });
    rerender(<PlaylistsScreen onOpenCollection={NOTHING} />);
    expect(screen.getByText('Couldn’t create this playlist. Try again.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Then the playlists are still there
    expect(screen.getByText('Road trip')).toBeTruthy();
    expect(screen.queryByText('Can’t load your playlists')).toBeNull();
  });

  it('fills the page with a way to retry when the playlists can’t load', () => {
    // Given a server that is off
    const handleRefresh = mock();
    answerWith({ playlists: [], error: 'Network failed', refresh: handleRefresh });
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);

    // When Try again is pressed
    expect(screen.getByText('Can’t load your playlists')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Then the playlists are asked for again
    expect(handleRefresh).toHaveBeenCalledTimes(1);
  });

  it('deletes a playlist only after the question is answered', async () => {
    // Given a playlist's menu
    const handleDelete = mock(async () => true);
    answerWith({ deletePlaylist: handleDelete });
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);
    openDeleteQuestion();
    expect(screen.getByText('Delete “Road trip”?')).toBeTruthy();
    expect(handleDelete).not.toHaveBeenCalled();

    // When Delete is pressed
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-delete-playlist-button'));
    });

    // Then that playlist is deleted and the sheet closes
    expect(screen.queryAllByText('Delete “Road trip”?')).toHaveLength(0);
    expect(handleDelete).toHaveBeenCalledWith('road-trip');
  });

  it('holds both answers while the playlist is being deleted', () => {
    // Given a server that takes its time
    answerWith({ deletePlaylist: () => new Promise<boolean>(NOTHING) });
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);
    openDeleteQuestion();

    // When Delete is pressed
    fireEvent.click(screen.getByTestId('confirm-delete-playlist-button'));

    // Then it says so and neither button can be pressed
    const confirm = screen.getByRole('button', { name: 'Deleting…' });
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('says in the sheet when the playlist can’t be deleted', async () => {
    // Given a server that refuses
    answerWith({ deletePlaylist: async () => false });
    render(<PlaylistsScreen onOpenCollection={NOTHING} />);
    openDeleteQuestion();

    // When Delete is pressed
    fireEvent.click(screen.getByTestId('confirm-delete-playlist-button'));

    // Then the question stays and explains
    await waitFor(() =>
      expect(screen.getByText('Couldn’t delete this playlist. Try again.')).toBeTruthy(),
    );
    expect(screen.getByText('Delete “Road trip”?')).toBeTruthy();
  });
});
