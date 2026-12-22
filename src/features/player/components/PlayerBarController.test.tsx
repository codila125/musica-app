import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';
import { dockPlayer } from '@/features/player/player-dock.store';
import { PlayerProvider } from '@/features/player/player-provider';
import {
  type AudioPlaylistStatus,
  makeAudioPlaylistStatus,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import { PlayerBarController } from './PlayerBarController';
import { PlayerDock } from './PlayerDock';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

const STATUS = makeAudioPlaylistStatus({ currentTime: 12, duration: 65 });

const audioSpies = spyOnAudioPlaylist();
const useAudioPlaylistStatusSpy = audioSpies.useAudioPlaylistStatus;
const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');

beforeEach(() => {
  useAudioPlaylistStatusSpy.mockReturnValue(STATUS);
  artworkSpy.mockClear();
});

afterEach(() => act(() => dockPlayer(null)));

afterAll(() => {
  audioSpies.restore();
  artworkSpy.mockRestore();
});

/** A screen that plays something, beside the player it hands its controls to. */
async function renderScreen(overrides: Partial<ComponentProps<typeof PlayerBarController>> = {}) {
  await act(async () => {
    render(
      <PlayerProvider>
        <PlayerBarController
          isFocused
          track={TRACK}
          isPlaying={false}
          hasNext={false}
          hasPrevious={false}
          onSeek={() => {}}
          onPressPlayPause={() => {}}
          onPressNext={() => {}}
          onPressPrevious={() => {}}
          {...overrides}
        />
        <PlayerDock />
      </PlayerProvider>,
    );
  });
}

describe('PlayerBarController', () => {
  it('leaves the player alone while its screen is not in view', async () => {
    // Given a screen behind another one

    // When it renders
    await renderScreen({ isFocused: false });

    // Then no player is shown for it
    expect(screen.queryByText('Track One')).toBeNull();
  });

  it('reads playback progress from the player provider', async () => {
    // Given a screen whose song is playing
    await renderScreen();

    // When the player opens
    fireEvent.click(screen.getByLabelText('Open player'));

    // Then it shows the provider's current progress and duration
    expect(screen.getByText('0:12')).toBeTruthy();
    expect(screen.getByText('1:05')).toBeTruthy();
  });

  it('keeps the open queue from rerendering on progress updates', async () => {
    // Given the full player with its queue open
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    useAudioPlaylistStatusSpy.mockImplementation(() => {
      const [status, setStatus] = useState(STATUS);
      publishStatus = setStatus;
      return status;
    });
    await renderScreen({
      hasNext: true,
      queueTracks: [TRACK, NEXT_TRACK],
      onSelectQueueTrack: () => {},
    });
    fireEvent.click(screen.getByLabelText('Open player'));
    fireEvent.click(screen.getByLabelText('Open Up Next'));
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When playback progress advances
    act(() => publishStatus({ ...STATUS, currentTime: 13 }));

    // Then the progress updates while the static queue rows do not rerender
    expect(screen.getByText('0:13')).toBeTruthy();
    expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount);
  });
});
