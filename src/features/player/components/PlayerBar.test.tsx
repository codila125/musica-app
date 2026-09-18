import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar } from './PlayerBar';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

describe('PlayerBar', () => {
  it('calls playback controls when their buttons are pressed', () => {
    // Given a player bar with all controls available
    let playCount = 0;
    let nextCount = 0;
    let previousCount = 0;

    // When each control is pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        hasNext
        hasPrevious
        onPressPlayPause={() => {
          playCount += 1;
        }}
        onPressNext={() => {
          nextCount += 1;
        }}
        onPressPrevious={() => {
          previousCount += 1;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Play'));
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then each handler runs once
    expect(playCount).toBe(1);
    expect(nextCount).toBe(1);
    expect(previousCount).toBe(1);
  });

  it('does not call unavailable next and previous controls', () => {
    // Given a player bar at the ends of the queue
    let nextCount = 0;
    let previousCount = 0;

    // When the unavailable controls are pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        hasNext={false}
        hasPrevious={false}
        onPressPlayPause={() => {}}
        onPressNext={() => {
          nextCount += 1;
        }}
        onPressPrevious={() => {
          previousCount += 1;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then neither unavailable handler runs
    expect(nextCount).toBe(0);
    expect(previousCount).toBe(0);
  });
});
