import { describe, expect, it } from 'bun:test';

import { windowLayoutFor } from './window-layout';

describe('windowLayoutFor', () => {
  it('keeps the nav along the bottom on phones', () => {
    // Given the widest phone window

    // When its layout is chosen
    const layout = windowLayoutFor({ width: 599 });

    // Then nothing is taken from the sides
    expect(layout).toMatchObject({ windowClass: 'phone', railWidth: 0, albumColumns: 2 });
  });

  it('stands the record on its side on an open foldable', () => {
    // Given an open foldable

    // When its layout is chosen
    const layout = windowLayoutFor({ width: 720 });

    // Then the rail is on the left and there is no player panel
    expect(layout.windowClass).toBe('medium');
    expect(layout.railWidth).toBeGreaterThan(0);
    expect(layout.playerPanelWidth).toBe(0);
  });

  it('keeps the player open beside two columns of songs on a large tablet', () => {
    // Given a tablet in landscape

    // When its layout is chosen
    const layout = windowLayoutFor({ width: 1280 });

    // Then songs get two columns and the player has its own panel
    expect(layout).toMatchObject({ windowClass: 'large', trackColumns: 2, albumColumns: 4 });
    expect(layout.playerPanelWidth).toBeGreaterThan(300);
  });
});
