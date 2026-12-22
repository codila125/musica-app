import { afterEach, describe, expect, it, mock } from 'bun:test';

import {
  type DockedPlayer,
  dockPlayer,
  getDockedPlayer,
  subscribeToDockedPlayer,
} from './player-dock.store';

const PLAYER = { isPlaying: true } as DockedPlayer;

afterEach(() => dockPlayer(null));

describe('docked player', () => {
  it('uses the controls of the last screen that handed them over', () => {
    // Given one screen's controls
    dockPlayer(PLAYER);

    // When another screen hands over its own
    const other = { ...PLAYER, isPlaying: false };
    dockPlayer(other);

    // Then the player uses those
    expect(getDockedPlayer()).toBe(other);
  });

  it('tells the player when the controls change', () => {
    // Given a player that is listening
    const listener = mock();
    const unsubscribe = subscribeToDockedPlayer(listener);

    // When a screen hands over its controls
    dockPlayer(PLAYER);
    unsubscribe();

    // Then the player hears about it
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
