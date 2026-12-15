import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as playerHook from '@/features/player/hooks/use-player';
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

async function renderOfflineScreen(): Promise<void> {
  await act(async () => {
    render(
      <PlayerProvider>
        <OfflineScreen />
      </PlayerProvider>,
    );
  });
}

describe('OfflineScreen', () => {
  it('keeps sort at the top and moves shuffle into the player', async () => {
    // Given a downloaded track that can be played

    // When the offline screen opens and the track starts playing
    await renderOfflineScreen();
    fireEvent.click(screen.getByText('Track One'));
    const shuffleButton = screen.getByTestId('shuffle-button');

    // Then sort remains above the list and shuffle belongs to the player
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    expect(screen.getByTestId('player-bar-overlay').contains(shuffleButton)).toBe(true);
  });

  it('shows downloaded tracks and removes one from its action menu', async () => {
    // Given one downloaded track

    // When the Offline screen opens and the removal action is pressed
    await renderOfflineScreen();
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Remove from downloads'));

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
    expect(screen.getByTestId('playback-progress-row')).toBeTruthy();
    expect(screen.getByTestId('download-control')).toBeTruthy();
  });

  it('plays a random downloaded track from the random button', async () => {
    // Given one downloaded track and nothing playing
    await renderOfflineScreen();

    // When the random button is pressed
    fireEvent.click(screen.getByLabelText('Play a random song'));

    // Then the downloaded track starts and the player controls appear
    await waitFor(() => expect(screen.getByTestId('playback-progress-row')).toBeTruthy());
  });

  it('queues every download in random order from the random button', async () => {
    // Given two downloads listed in title order
    downloadedTracks = [TRACK, SECOND_TRACK];
    await renderOfflineScreen();

    // When the random button is pressed
    fireEvent.click(screen.getByLabelText('Play a random song'));

    // Then playback starts from a queue holding both downloads
    await waitFor(() => expect(screen.getByTestId('playback-progress-row')).toBeTruthy());
    const queuedIds = playerControlsSpy.mock.lastCall?.[0].map((track) => track.id) ?? [];
    expect([...queuedIds].sort()).toEqual(['track-1', 'track-2']);
  });

  it('shows the empty state when no tracks are downloaded', async () => {
    // Given there are no downloaded tracks
    downloadedTracks = [];

    // When the offline screen opens
    await renderOfflineScreen();

    // Then it explains that the library has no tracks
    expect(screen.getByText('No tracks found')).toBeTruthy();
  });

  it('hides search, sort, and random when nothing is downloaded', async () => {
    // Given there are no downloaded tracks
    downloadedTracks = [];

    // When the offline screen opens
    await renderOfflineScreen();

    // Then there is nothing to search, sort, or pick at random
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
    const input = screen.getByPlaceholderText('Search tracks');
    fireEvent.change(input, { target: { value: 'missing' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then the search can still be changed or cleared
    expect(screen.getByPlaceholderText('Search tracks')).toBeTruthy();
  });

  it('filters downloaded tracks from the native search control', async () => {
    // Given multiple downloaded tracks
    downloadedTracks = [TRACK, SECOND_TRACK];

    // When the Offline screen searches for one title
    await renderOfflineScreen();
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByPlaceholderText('Search tracks');
    fireEvent.change(input, { target: { value: 'second' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then only the matching downloaded track is visible
    expect(screen.queryByText('Track One')).toBeNull();
    expect(screen.getByText('Second Track')).toBeTruthy();
  });
});
