import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { render, screen } from '@testing-library/react';

import * as audio from 'expo-audio';
import type { AudioStatus } from 'expo-audio';
import type { Track } from '@/shared/types/track';

import { PlayerBarController } from './PlayerBarController';
import { PlayerProvider } from '../player-provider';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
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

beforeEach(() => {
  useAudioPlayerStatusSpy.mockReturnValue(STATUS);
});

afterAll(() => {
  useAudioPlayerStatusSpy.mockRestore();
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
});
