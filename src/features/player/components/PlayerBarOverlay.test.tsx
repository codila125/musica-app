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
  it('uses the native bottom inset without adding a platform offset', () => {
    // Given a player bar displayed over a native tabs screen

    // When the overlay renders
    render(
      <PlayerBarOverlay
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // Then the native safe area handles both the tab bar and system navigation area
    expect(screen.getByLabelText('bottom-safe-area')).toBeTruthy();
    expect(screen.getByTestId('player-bar-overlay').style.bottom).toBe('');
    expect(getComputedStyle(screen.getByTestId('player-bar-overlay')).paddingBottom).toBe('8px');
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
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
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

  it('leaves the music list outside the player hit area', () => {
    // Given a player bar displayed while the music list is visible
    render(
      <PlayerBarOverlay
        track={TRACK}
        isPlaying={true}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // When the overlay is laid out
    const overlay = screen.getByTestId('player-bar-overlay');

    // Then it only occupies the space above the native tab bar
    expect(overlay.style.top).toBe('');
  });
});
