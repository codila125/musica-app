import { render } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar, type PlayerBarProps } from './PlayerBar';

export const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

export const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

export function makePlayerBarProps(overrides: Partial<PlayerBarProps> = {}): PlayerBarProps {
  return {
    track: TRACK,
    isPlaying: false,
    currentTime: 0,
    duration: 1,
    hasNext: false,
    hasPrevious: false,
    onSeek: () => {},
    onPressPlayPause: () => {},
    onPressNext: () => {},
    onPressPrevious: () => {},
    ...overrides,
  };
}

export function renderPlayerBar(
  overrides: Partial<PlayerBarProps> = {},
): ReturnType<typeof render> {
  return render(<PlayerBar {...makePlayerBarProps(overrides)} />);
}
