import { describe, expect, it } from 'bun:test';

import { ANCHORED_CARD_WIDTH, sheetCardPosition } from './sheet-position';

const WINDOW = { width: 800, height: 1000 };

describe('sheetCardPosition', () => {
  it('opens to the left of the button it came from', () => {
    // Given a button near the right edge
    const anchor = { x: 760, y: 300 };

    // When the card is placed
    const card = sheetCardPosition({ anchor, window: WINDOW, cardHeight: 200 });

    // Then it ends at the button and starts level with it
    expect(card.left + ANCHORED_CARD_WIDTH).toBe(760);
    expect(card.top).toBe(300);
  });

  it('moves up when it would run off the bottom', () => {
    // Given a button near the bottom edge
    const anchor = { x: 760, y: 950 };

    // When the card is placed
    const card = sheetCardPosition({ anchor, window: WINDOW, cardHeight: 400 });

    // Then the whole card is on the screen
    expect(card.top + 400).toBeLessThan(WINDOW.height);
  });

  it('stays on the screen beside a button near the left edge', () => {
    // Given a button near the left edge
    const anchor = { x: 40, y: 300 };

    // When the card is placed
    const card = sheetCardPosition({ anchor, window: WINDOW, cardHeight: 200 });

    // Then it starts inside the window
    expect(card.left).toBeGreaterThan(0);
  });
});
