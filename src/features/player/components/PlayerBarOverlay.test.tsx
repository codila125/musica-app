import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

const { PlayerBarOverlay } = await import('./PlayerBarOverlay');

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

describe('PlayerBarOverlay', () => {
  it('anchors the player to the native bottom safe area', () => {
    // Given a player bar displayed over a native tabs screen

    // When the overlay renders
    render(
      <PlayerBarOverlay
        track={TRACK}
        isPlaying={false}
        hasNext={false}
        hasPrevious={false}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // Then it uses the platform-provided bottom safe area
    expect(screen.getByLabelText('bottom-safe-area')).toBeTruthy();
    expect(screen.getByText('Track One')).toBeTruthy();
  });

  it('keeps playback controls interactive inside the safe area', () => {
    // Given a player bar with a playable track
    let playCount = 0;

    // When play is pressed
    render(
      <PlayerBarOverlay
        track={TRACK}
        isPlaying={false}
        hasNext={false}
        hasPrevious={false}
        onPressPlayPause={() => {
          playCount += 1;
        }}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Play'));

    // Then the control remains connected
    expect(playCount).toBe(1);
  });
});
