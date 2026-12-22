import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { PlayerDock } from '@/features/player/components/PlayerDock';
import * as playerHook from '@/features/player/hooks/use-player';
import { dockPlayer, getDockedPlayer } from '@/features/player/player-dock.store';
import { PlayerProvider } from '@/features/player/player-provider';
import type { Track } from '@/shared/types/track';
import * as downloadsHook from './hooks/use-downloads';

const TRACK: Track = {
  id: 'track-1',
  uri: 'https://example.com/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const SECOND_TRACK: Track = {
  id: 'track-2',
  uri: 'https://example.com/track-2.mp3',
  title: 'Second Track',
  durationMs: 1000,
};

let removeCount = 0;
let downloadedTracks: readonly Track[] = [TRACK];

const useDownloadsSpy = spyOn(downloadsHook, 'useDownloads');
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls');

afterAll(() => {
  useDownloadsSpy.mockRestore();
  playerControlsSpy.mockRestore();
});

useDownloadsSpy.mockImplementation(() => ({
  downloadedTracks,
  isDownloaded: () => true,
  isDownloading: () => false,
  download: () => {},
  remove: () => {
    removeCount += 1;
  },
}));

const { OfflineScreen } = await import('./OfflineScreen');

beforeEach(() => {
  removeCount = 0;
  downloadedTracks = [TRACK];
  useDownloadsSpy.mockImplementation(() => ({
    downloadedTracks,
    isDownloaded: () => true,
    isDownloading: () => false,
    download: () => {},
    remove: () => {
      removeCount += 1;
    },
  }));
});

afterEach(() => dockPlayer(null));

async function renderOfflineScreen(onBrowseSongs: () => void = () => {}): Promise<void> {
  await act(async () => {
    render(
      <PlayerProvider>
        <OfflineScreen onBrowseSongs={onBrowseSongs} />
        <PlayerDock />
      </PlayerProvider>,
    );
  });
}

describe('OfflineScreen', () => {
  it('says how many songs are saved', async () => {
    // Given two downloads
    downloadedTracks = [TRACK, SECOND_TRACK];

    // When the Offline screen opens
    await renderOfflineScreen();

    // Then the card counts them
    expect(screen.getByText('2 songs downloaded')).toBeTruthy();
    expect(screen.getByText('These play without a connection.')).toBeTruthy();
  });

  it('sorts the downloads', async () => {
    // Given two downloads
    downloadedTracks = [SECOND_TRACK, TRACK];
    await renderOfflineScreen();

    // When reverse title order is chosen
    fireEvent.click(screen.getByTestId('sort-button'));
    fireEvent.click(screen.getByLabelText('Z–A'));

    // Then the songs follow it
    expect(
      screen.getAllByText(/^(Track One|Second Track)$/).map((song) => song.textContent),
    ).toEqual(['Track One', 'Second Track']);
  });

  it('shows downloaded tracks and removes one from its action menu', async () => {
    // Given one downloaded track

    // When the Offline screen opens and the removal action is pressed
    await renderOfflineScreen();
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove from downloads' }));

    // Then the offline list is connected to download removal
    expect(screen.getByText('Track One')).toBeTruthy();
    expect(removeCount).toBe(1);
  });

  it('does not offer playlist membership from downloaded tracks', async () => {
    // Given a downloaded track in the Offline section

    // When the track action menu opens
    await renderOfflineScreen();
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then no curated Offline Songs action is offered
    expect(screen.queryByText('Add to Offline Songs')).toBeNull();
  });

  it('shows playback controls after a downloaded track is selected', async () => {
    // Given one downloaded track in the offline library
    await renderOfflineScreen();

    // When the user selects that track
    fireEvent.click(screen.getByText('Track One'));

    // Then the player controls expose the current track and offline action
    expect(getDockedPlayer()?.track.id).toBe('track-1');
    expect(getDockedPlayer()?.downloadAction?.isDownloaded).toBe(true);
  });

  it('plays a random downloaded track from the shuffle button', async () => {
    // Given one downloaded track and nothing playing
    await renderOfflineScreen();

    // When the shuffle button is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));

    // Then the downloaded track starts and the player controls appear
    await waitFor(() => expect(getDockedPlayer()?.track).toBeDefined());
  });

  it('queues every download in random order from the shuffle button', async () => {
    // Given two downloads listed in title order
    downloadedTracks = [TRACK, SECOND_TRACK];
    await renderOfflineScreen();

    // When the shuffle button is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));

    // Then playback starts from a queue holding both downloads
    await waitFor(() => expect(getDockedPlayer()?.track).toBeDefined());
    const queuedIds = playerControlsSpy.mock.lastCall?.[0].map((track) => track.id) ?? [];
    expect([...queuedIds].sort()).toEqual(['track-1', 'track-2']);
  });

  it('says when nothing is saved and leads to the songs', async () => {
    // Given there are no downloaded tracks
    downloadedTracks = [];
    const handleBrowse = mock();
    await renderOfflineScreen(handleBrowse);

    // When Browse songs is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Browse songs' }));

    // Then the page explained itself and leads there
    expect(screen.getByText('Nothing saved yet')).toBeTruthy();
    expect(handleBrowse).toHaveBeenCalledTimes(1);
  });

  it('hides search, sort and shuffle when nothing is downloaded', async () => {
    // Given there are no downloaded tracks
    downloadedTracks = [];

    // When the offline screen opens
    await renderOfflineScreen();

    // Then there is nothing to search, sort or shuffle
    expect(screen.queryByTestId('random-button')).toBeNull();
    expect(screen.queryByTestId('search-button')).toBeNull();
    expect(screen.queryByTestId('sort-button')).toBeNull();
  });

  it('keeps search available when a search matches no downloads', async () => {
    // Given a downloaded track
    downloadedTracks = [TRACK];

    // When a search matches nothing
    await renderOfflineScreen();
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByPlaceholderText('Search songs');
    fireEvent.change(input, { target: { value: 'missing' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then the search can still be changed or cleared
    expect(screen.getByText('No songs found')).toBeTruthy();
    expect(screen.getByPlaceholderText('Search songs')).toBeTruthy();
  });

  it('filters downloaded tracks from the search field', async () => {
    // Given multiple downloaded tracks
    downloadedTracks = [TRACK, SECOND_TRACK];

    // When the Offline screen searches for one title
    await renderOfflineScreen();
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByPlaceholderText('Search songs');
    fireEvent.change(input, { target: { value: 'second' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then only the matching downloaded track is visible
    expect(screen.queryByText('Track One')).toBeNull();
    expect(screen.getByLabelText('Actions for Second Track')).toBeTruthy();
  });
});
