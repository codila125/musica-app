import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { makePlayerBarProps } from './PlayerBar.test-support';

const { PlayerBarOverlay } = await import('./PlayerBarOverlay');

describe('PlayerBarOverlay', () => {
  it('uses the native bottom inset without adding a platform offset', () => {
    // Given a player bar displayed over a native tabs screen

    // When the overlay renders
    render(<PlayerBarOverlay {...makePlayerBarProps()} />);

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
        {...makePlayerBarProps({
          onPressPlayPause: () => {
            playCount += 1;
          },
        })}
      />,
    );
    fireEvent.click(screen.getByLabelText('Play'));

    // Then the control remains connected
    expect(playCount).toBe(1);
  });

  it('leaves the music list outside the player hit area', () => {
    // Given a player bar displayed while the music list is visible
    render(<PlayerBarOverlay {...makePlayerBarProps({ isPlaying: true })} />);

    // When the overlay is laid out
    const overlay = screen.getByTestId('player-bar-overlay');

    // Then it only occupies the space above the native tab bar
    expect(overlay.style.top).toBe('');
  });
});
