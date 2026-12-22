import { afterAll, describe, expect, it, spyOn } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Dimensions, Text } from 'react-native';

import { Playback, TRACK } from '@/features/player/components/player-dock.test-support';
import { useDock } from '@/shared/layout/dock';

import { DockProvider } from './DockProvider';

const dimensions = spyOn(Dimensions, 'get').mockReturnValue({
  width: 411,
  height: 890,
  scale: 1,
  fontScale: 1,
});

afterAll(() => dimensions.mockRestore());

function PlayerRoom(): ReactElement {
  return <Text testID="room">{useDock().player}</Text>;
}

function renderDock({ isPlayerHidden }: { readonly isPlayerHidden: boolean }): number {
  render(
    <Playback controls={{ currentTrack: TRACK }}>
      <DockProvider isPlayerHidden={isPlayerHidden}>
        <PlayerRoom />
      </DockProvider>
    </Playback>,
  );
  return Number(screen.getByTestId('room').textContent);
}

describe('DockProvider', () => {
  it('keeps room for the mini player while a song is loaded', () => {
    // Given a tab that shows the player

    // When a song is loaded
    const room = renderDock({ isPlayerHidden: false });

    // Then pages end above it
    expect(room).toBeGreaterThan(0);
  });

  it('gives that room back on a tab without a player', () => {
    // Given a tab that hides the player

    // When a song is loaded
    const room = renderDock({ isPlayerHidden: true });

    // Then pages use the whole height
    expect(room).toBe(0);
  });
});
