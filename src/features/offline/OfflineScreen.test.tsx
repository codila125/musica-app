import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { PlayerProvider } from '@/features/player/player-provider';
import type { Track } from '@/shared/types/track';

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

mock.module('@/features/offline/hooks/use-downloads', () => ({
  useDownloads: () => ({
    downloadedTracks,
    isDownloaded: () => true,
    isDownloading: () => false,
    download: () => {},
    remove: () => {
      removeCount += 1;
    },
  }),
}));

const { OfflineScreen } = await import('./OfflineScreen');

beforeEach(() => {
  removeCount = 0;
  downloadedTracks = [TRACK];
});

describe('OfflineScreen', () => {
  it('shows sorting and shuffle controls for downloaded tracks', () => {
    // Given downloaded tracks are available

    // When the offline screen opens
    render(
      <PlayerProvider>
        <OfflineScreen />
      </PlayerProvider>,
    );

    // Then offline playback exposes both controls
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    expect(screen.getByTestId('shuffle-button')).toBeTruthy();
  });

  it('shows downloaded tracks and removes one from its action menu', () => {
    // Given one downloaded track

    // When the Offline screen opens and the removal action is pressed
    render(
      <PlayerProvider>
        <OfflineScreen />
      </PlayerProvider>,
    );
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Remove from downloads'));

    // Then the offline list is connected to download removal
    expect(screen.getByText('Track One')).toBeTruthy();
    expect(removeCount).toBe(1);
  });

  it('filters downloaded tracks from the native search control', () => {
    // Given multiple downloaded tracks
    downloadedTracks = [TRACK, SECOND_TRACK];

    // When the Offline screen searches for one title
    render(
      <PlayerProvider>
        <OfflineScreen />
      </PlayerProvider>,
    );
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByPlaceholderText('Search tracks');
    fireEvent.change(input, { target: { value: 'second' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then only the matching downloaded track is visible
    expect(screen.queryByText('Track One')).toBeNull();
    expect(screen.getByText('Second Track')).toBeTruthy();
  });
});
