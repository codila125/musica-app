import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

import * as activeSourceHook from '@/features/library/hooks/use-active-music-source';
import type { MusicSource } from '@/features/library/library.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { PlaylistSummary } from '@/shared/types/playlist';
import * as collectionsHook from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';

type CollectionsState = {
  readonly playlists: readonly PlaylistSummary[];
  readonly favoriteIds: readonly string[];
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
  readonly create: (name: string) => Promise<boolean>;
  readonly deletePlaylist: (playlistId: string) => Promise<boolean>;
  readonly addTrack: (playlistId: string, trackId: string) => Promise<boolean>;
  readonly removeTrack: (playlistId: string, entryId: string) => Promise<boolean>;
  readonly setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>;
};

let activeSource: MusicSource | null = 'jellyfin';
let openedCollection: PlaylistCollectionRoute | null = null;
let createdName = '';
let deletedPlaylistId = '';
let collections: CollectionsState;

type NativeButtonProps = {
  readonly disabled?: boolean;
  readonly label?: string;
  readonly onPress?: () => void;
  readonly style?: { readonly paddingHorizontal?: number; readonly paddingVertical?: number };
  readonly testID?: string;
};

function MockNativeButton({
  disabled,
  label,
  onPress,
  style,
  testID,
}: NativeButtonProps): ReactElement {
  return (
    <button
      data-native-button="true"
      data-testid={testID}
      disabled={disabled}
      onClick={onPress}
      style={{
        paddingBottom: style?.paddingVertical,
        paddingLeft: style?.paddingHorizontal,
        paddingRight: style?.paddingHorizontal,
        paddingTop: style?.paddingVertical,
      }}
      type="button"
    >
      {label}
    </button>
  );
}

function MockNativeHost({ children }: { readonly children?: ReactNode }): ReactElement {
  return <>{children}</>;
}

await mockModuleForFile('@expo/ui', () => ({ Button: MockNativeButton, Host: MockNativeHost }));

const activeSourceSpy = spyOn(activeSourceHook, 'useActiveMusicSource');
const collectionsSpy = spyOn(collectionsHook, 'usePlaylistCollections');
const { PlaylistsScreen } = await import('./PlaylistsScreen');

function makePlaylists(count: number): readonly PlaylistSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `playlist-${index}`,
    name: `Playlist ${index}`,
    trackCount: index,
  }));
}

beforeEach(() => {
  activeSource = 'jellyfin';
  openedCollection = null;
  createdName = '';
  deletedPlaylistId = '';
  collections = {
    playlists: [{ id: 'road-trip', name: 'Road trip', trackCount: 3 }],
    favoriteIds: ['track-1'],
    isLoading: false,
    error: null,
    refresh: () => {},
    create: async (name) => {
      createdName = name;
      return true;
    },
    deletePlaylist: async (playlistId) => {
      deletedPlaylistId = playlistId;
      return true;
    },
    addTrack: async () => true,
    removeTrack: async () => true,
    setFavorite: async () => true,
  };
  activeSourceSpy.mockImplementation(() => ({
    available: ['local', 'jellyfin'],
    activeSource,
    selectSource: () => {},
  }));
  collectionsSpy.mockImplementation(() => collections);
});

afterAll(() => {
  activeSourceSpy.mockRestore();
  collectionsSpy.mockRestore();
});

describe('PlaylistsScreen', () => {
  it('renders only the first playlist window', () => {
    // Given a server with many playlists
    collections = { ...collections, playlists: makePlaylists(100) };

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // Then distant rows are left unmounted until they enter the list window
    expect(screen.getByTestId('playlist-collection-playlist-0')).toBeTruthy();
    expect(screen.queryByTestId('playlist-collection-playlist-99')).toBeNull();
  });

  it('shows favorites before source playlists', () => {
    // Given playlists from the active Jellyfin source

    // When the Playlists page opens
    render(<PlaylistsScreen onOpenCollection={(collection) => (openedCollection = collection)} />);

    // Then the page preserves the requested collection order
    const rows = screen.getAllByTestId(/^playlist-collection-/);
    expect(rows.map((row) => row.textContent)).toEqual(['Favorites1 song›', 'Road trip3 songs›']);
    expect(screen.queryByTestId('playlist-collection-offline')).toBeNull();
  });

  it('shows the Favorites and playlist names at the same larger text size', () => {
    // Given the Favorites collection and a server playlist
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When both collection names are displayed
    const favoriteName = screen.getByText('Favorites');
    const playlistName = screen.getByText('Road trip');

    // Then each name uses the same 16-point text size
    expect(getComputedStyle(favoriteName).fontSize).toBe('16px');
    expect(getComputedStyle(playlistName).fontSize).toBe('16px');
  });

  it('shows the playlists section title at the larger text size', () => {
    // Given the playlist screen is open
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When the section heading is displayed
    const title = screen.getByText('Your playlists');

    // Then it uses the regular 16-point text size
    expect(getComputedStyle(title).fontSize).toBe('16px');
  });

  it('renders the new playlist action with a native button and larger padding', () => {
    // Given a source that supports creating playlists
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When the playlist actions are displayed
    const button = screen.getByTestId('create-playlist-button');

    // Then the create action uses the native button with a larger hit area
    expect(button.getAttribute('data-native-button')).toBe('true');
    expect(getComputedStyle(button).paddingTop).toBe('8px');
    expect(getComputedStyle(button).paddingLeft).toBe('16px');
  });

  it('opens the selected server playlist for the active source', () => {
    // Given a server playlist from Jellyfin
    render(<PlaylistsScreen onOpenCollection={(collection) => (openedCollection = collection)} />);

    // When the playlist row is selected
    fireEvent.click(screen.getByTestId('playlist-collection-road-trip'));

    // Then the playlist id and source are passed to navigation
    expect(openedCollection).toEqual({
      kind: 'playlist',
      source: 'jellyfin',
      playlistId: 'road-trip',
      playlistName: 'Road trip',
    });
  });

  it('places the playlist action menu at the left of its title row', () => {
    // Given a server playlist is visible
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When the playlist row is displayed
    const playlistButton = screen.getByTestId('playlist-collection-road-trip');
    const actionMenu = screen.getByTestId('playlist-actions-road-trip');

    // Then the action menu is the first control beside the playlist title
    expect(playlistButton.parentElement?.firstElementChild).toBe(actionMenu);
  });

  it('creates a named server playlist', async () => {
    // Given the active source supports server playlists
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When a playlist name is submitted
    fireEvent.click(screen.getByText('New playlist'));
    fireEvent.change(screen.getByPlaceholderText('Playlist name'), {
      target: { value: 'Late night' },
    });
    fireEvent.click(screen.getByText('Create'));

    // Then the name is sent to the selected server and the dialog closes
    await waitFor(() => expect(createdName).toBe('Late night'));
    await waitFor(() => expect(screen.queryByPlaceholderText('Playlist name')).toBeNull());
  });

  it('deletes a playlist from its action menu after confirming the selected name', async () => {
    // Given a server playlist is visible
    render(<PlaylistsScreen onOpenCollection={() => {}} />);

    // When Delete is chosen from that playlist's action menu
    fireEvent.click(screen.getByLabelText('Actions for playlist Road trip'));
    expect(screen.getByText('⋮')).toBeTruthy();
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.getByText('Delete “Road trip”?')).toBeTruthy();
    expect(deletedPlaylistId).toBe('');
    fireEvent.click(screen.getByTestId('confirm-delete-playlist-button'));

    // Then the selected playlist is deleted and the confirmation closes
    await waitFor(() => expect(deletedPlaylistId).toBe('road-trip'));
    expect(screen.queryByText('Delete “Road trip”?')).toBeNull();
  });
});
