import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Pressable, Text } from 'react-native';

import { makeDownloadActions } from '@/features/offline/downloads.test-support';
import { makeTrack } from '@/shared/types/track.test-support';

import { useTrackActionMenu } from './TrackActionMenu';
import type { TrackMenuSources, TrackPlaylistActions } from './track-menu-entries';

const TRACK = makeTrack({ artist: 'Eminem', format: 'FLAC' });

function MenuHarness({ sources }: { readonly sources: TrackMenuSources }): ReactElement {
  const { openMenu, menu } = useTrackActionMenu(sources);
  return (
    <>
      <Pressable onPress={() => openMenu(TRACK, { x: 0, y: 0 })}>
        <Text>Open menu</Text>
      </Pressable>
      {menu}
    </>
  );
}

function openMenu(sources: Partial<TrackMenuSources>): void {
  render(<MenuHarness sources={{ currentTrackId: null, ...sources }} />);
  fireEvent.click(screen.getByText('Open menu'));
}

function press(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

function makePlaylistActions(overrides: Partial<TrackPlaylistActions> = {}): TrackPlaylistActions {
  return {
    playlists: [{ id: 'playlist-1', name: 'Evening drive', trackCount: 24 }],
    isLoading: false,
    onAddToPlaylist: () => {},
    ...overrides,
  };
}

describe('useTrackActionMenu', () => {
  it('names the song it is for', () => {
    // Given a song with an artist and a format

    // When its menu opens
    openMenu({ downloadActions: makeDownloadActions() });

    // Then the song and its details head the menu
    expect(screen.getByText('Track One')).toBeTruthy();
    expect(screen.getByText('Eminem · FLAC · 1:05')).toBeTruthy();
  });

  it('does what was chosen and closes', () => {
    // Given a song that is not downloaded
    const handleDownload = mock();
    openMenu({ downloadActions: makeDownloadActions({ onDownload: handleDownload }) });

    // When Download is chosen
    press('Download');

    // Then the song downloads and the menu is gone
    expect(handleDownload).toHaveBeenCalledWith(TRACK);
    expect(screen.queryByText('Download')).toBeNull();
  });

  it('can’t start a download that is already running', () => {
    // Given a song that is downloading
    const handleDownload = mock();
    openMenu({
      downloadActions: makeDownloadActions({
        isDownloading: () => true,
        onDownload: handleDownload,
      }),
    });

    // When the busy entry is pressed
    press('Downloading…');

    // Then nothing starts
    expect(handleDownload).not.toHaveBeenCalled();
  });

  it('only states that a song is downloaded where it can’t be removed', () => {
    // Given a downloaded song on a screen that can't remove it
    const handleRemove = mock();
    openMenu({
      downloadActions: makeDownloadActions({
        isDownloaded: () => true,
        onRemoveDownload: handleRemove,
      }),
    });

    // When the entry is pressed
    press('Downloaded');

    // Then nothing is removed
    expect(handleRemove).not.toHaveBeenCalled();
  });

  it('removes a downloaded song', () => {
    // Given a downloaded song that can be removed
    const handleRemove = mock();
    openMenu({
      downloadActions: makeDownloadActions({
        allowRemoveDownload: true,
        isDownloaded: () => true,
        onRemoveDownload: handleRemove,
      }),
    });

    // When removal is chosen
    press('Remove from downloads');

    // Then the song is removed
    expect(handleRemove).toHaveBeenCalledWith(TRACK);
  });

  it('plays a song next', () => {
    // Given another song is current
    const handlePlayNext = mock();
    openMenu({ currentTrackId: 'another-track', onPlayNext: handlePlayNext });

    // When Play next is chosen
    press('Play next');

    // Then the song goes to the queue
    expect(handlePlayNext).toHaveBeenCalledWith(TRACK);
  });

  it('marks a favorite and hands the song to its action', () => {
    // Given a song that is a favorite
    const handleFavorite = mock();
    openMenu({
      getTrackActions: () => [
        {
          id: 'favorite',
          title: 'Remove from Favorites',
          glyph: 'favorite',
          isSelected: true,
          onPress: handleFavorite,
        },
      ],
    });
    const entry = screen.getByRole('button', { name: 'Remove from Favorites' });
    expect(entry.getAttribute('aria-selected')).toBe('true');

    // When it is chosen
    fireEvent.click(entry);

    // Then the action gets the song
    expect(handleFavorite).toHaveBeenCalledWith(TRACK);
  });

  it('adds the song to the playlist that is picked', () => {
    // Given a server with a playlist
    const handleAdd = mock();
    openMenu({ playlistActions: makePlaylistActions({ onAddToPlaylist: handleAdd }) });

    // When that playlist is picked
    press('Add to playlist');
    expect(screen.getByText('24 songs')).toBeTruthy();
    press('Add to Evening drive');

    // Then the song goes there and the sheet closes
    expect(handleAdd).toHaveBeenCalledWith('playlist-1', TRACK);
    expect(screen.queryByText('Evening drive')).toBeNull();
  });

  it('returns to the playlists once a new one is made', async () => {
    // Given a server that can make playlists
    const handleCreate = mock(async () => true);
    openMenu({ playlistActions: makePlaylistActions({ onCreatePlaylist: handleCreate }) });
    press('Add to playlist');
    press('New playlist');

    // When one is named and made
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' Workout ' } });
    press('Create');

    // Then it is made and a playlist can be picked
    expect(handleCreate).toHaveBeenCalledWith('Workout');
    await waitFor(() => expect(screen.getByText('Evening drive')).toBeTruthy());
  });

  it('opens at its first step again after being closed on another', () => {
    // Given the sheet was closed while showing playlists
    openMenu({ playlistActions: makePlaylistActions() });
    press('Add to playlist');
    fireEvent.click(screen.getByLabelText('Close'));

    // When the menu opens again
    fireEvent.click(screen.getByText('Open menu'));

    // Then it starts with the song's actions
    expect(screen.getByRole('button', { name: 'Add to playlist' })).toBeTruthy();
    expect(screen.queryByText('Evening drive')).toBeNull();
  });
});
