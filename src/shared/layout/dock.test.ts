import { describe, expect, it } from 'bun:test';

import { dockFor } from './dock';
import { windowLayoutFor } from './window-layout';

const PHONE = windowLayoutFor({ width: 411 });
const FOLDABLE = windowLayoutFor({ width: 720 });
const TABLET = windowLayoutFor({ width: 1280 });

describe('dockFor', () => {
  it('stacks the mini player above the nav on a phone', () => {
    // Given a phone with a song playing

    // When the dock is measured
    const dock = dockFor({ layout: PHONE, bottomInset: 20, hasPlayer: true });

    // Then both take height and the sides stay free
    expect(dock).toEqual({ left: 0, right: 0, nav: 106, player: 88 });
  });

  it('gives the mini player no room when nothing plays', () => {
    // Given a phone with nothing playing

    // When the dock is measured
    const dock = dockFor({ layout: PHONE, bottomInset: 0, hasPlayer: false });

    // Then only the nav takes room
    expect(dock.player).toBe(0);
  });

  it('moves the nav to the left on a foldable', () => {
    // Given an open foldable with a song playing

    // When the dock is measured
    const dock = dockFor({ layout: FOLDABLE, bottomInset: 12, hasPlayer: true });

    // Then the bottom only holds the mini player
    expect(dock.left).toBeGreaterThan(0);
    expect(dock.nav).toBe(12);
    expect(dock.player).toBeGreaterThan(0);
  });

  it('opens the player at the right of a large tablet instead of a mini player', () => {
    // Given a large tablet with a song playing

    // When the dock is measured
    const dock = dockFor({ layout: TABLET, bottomInset: 0, hasPlayer: true });

    // Then the panel takes the right side
    expect(dock.right).toBeGreaterThan(300);
    expect(dock.player).toBe(0);
  });
});
