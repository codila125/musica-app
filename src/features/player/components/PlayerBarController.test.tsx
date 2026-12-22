import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { PlayerProvider } from '@/features/player/player-provider';
import {
  type AudioPlaylistStatus,
  makeAudioPlaylistStatus,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import { PlayerBarController } from './PlayerBarController';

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

afterAll(() => {
  audioSpies.restore();
  artworkSpy.mockRestore();
});

describe('PlayerBarController', () => {
  it('reads playback progress from the player provider', async () => {
    // Given a player provider and a current track

    // When the connected player bar renders
    await act(async () => {
      render(
        <PlayerProvider>
          <PlayerBarController
            track={TRACK}
            isPlaying={false}
            hasNext={false}
            hasPrevious={false}
            onSeek={() => {}}
            onPressPlayPause={() => {}}
            onPressNext={() => {}}
            onPressPrevious={() => {}}
          />
        </PlayerProvider>,
      );
    });

    // Then it displays the provider's current progress and duration
    expect(screen.getByText('0:12')).toBeTruthy();
    expect(screen.getByText('1:05')).toBeTruthy();
  });

  it('keeps the open queue from rerendering on progress updates', async () => {
    // Given a player with its Up Next panel open
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    useAudioPlaylistStatusSpy.mockImplementation(() => {
      const [status, setStatus] = useState(STATUS);
      publishStatus = setStatus;
      return status;
    });
    await act(async () => {
      render(
        <PlayerProvider>
          <PlayerBarController
            track={TRACK}
            isPlaying={false}
            hasNext
            hasPrevious={false}
            queueTracks={[TRACK, NEXT_TRACK]}
            onSeek={() => {}}
            onPressPlayPause={() => {}}
            onPressNext={() => {}}
            onPressPrevious={() => {}}
            onSelectQueueTrack={() => {}}
          />
        </PlayerProvider>,
      );
    });
    fireEvent.click(screen.getByLabelText('Open Up Next'));
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When playback progress advances
    act(() => publishStatus({ ...STATUS, currentTime: 13 }));

    // Then the progress updates while the static queue rows do not rerender
    expect(screen.getByText('0:13')).toBeTruthy();
    expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount);
  });
});
