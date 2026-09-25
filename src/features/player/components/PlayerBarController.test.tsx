import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { AudioStatus } from 'expo-audio';
import * as audio from 'expo-audio';
import { useState } from 'react';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import { PlayerProvider } from '../player-provider';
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

const STATUS: AudioStatus = {
  id: 'controller-player',
  currentTime: 12,
  playbackState: 'idle',
  timeControlStatus: 'paused',
  reasonForWaitingToPlay: '',
  mute: false,
  duration: 65,
  playing: false,
  loop: false,
  didJustFinish: false,
  isBuffering: false,
  isLoaded: true,
  playbackRate: 1,
  shouldCorrectPitch: true,
  isLive: false,
  currentOffsetFromLive: null,
  error: null,
};

const useAudioPlayerStatusSpy = spyOn(audio, 'useAudioPlayerStatus');
const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');

beforeEach(() => {
  useAudioPlayerStatusSpy.mockReturnValue(STATUS);
  artworkSpy.mockClear();
});

afterAll(() => {
  useAudioPlayerStatusSpy.mockRestore();
  artworkSpy.mockRestore();
});

describe('PlayerBarController', () => {
  it('reads playback progress from the player provider', () => {
    // Given a player provider and a current track

    // When the connected player bar renders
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

    // Then it displays the provider's current progress and duration
    expect(screen.getByText('0:12')).toBeTruthy();
    expect(screen.getByText('1:05')).toBeTruthy();
  });

  it('keeps the open queue from rerendering on progress updates', () => {
    // Given a player with its Up Next panel open
    let publishStatus: (status: AudioStatus) => void = () => {};
    useAudioPlayerStatusSpy.mockImplementation(() => {
      const [status, setStatus] = useState(STATUS);
      publishStatus = setStatus;
      return status;
    });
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
    fireEvent.click(screen.getByLabelText('Open Up Next'));
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When playback progress advances
    act(() => publishStatus({ ...STATUS, currentTime: 13 }));

    // Then the progress updates while the static queue rows do not rerender
    expect(screen.getByText('0:13')).toBeTruthy();
    expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount + 1);
  });
});
