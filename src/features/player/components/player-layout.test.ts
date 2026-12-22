import { describe, expect, it } from 'bun:test';

import { type PlayerLayout, playerLayoutFor } from './player-layout';

const PHONE = { width: 411, height: 890.5 };
const FOLDABLE = { width: 720, height: 820 };
const TABLET = { width: 800, height: 1280 };
const INSETS = { top: 34, bottom: 0 };

function bottomOf({ top, height }: PlayerLayout['title']): number {
  return top + height;
}

describe('playerLayoutFor on a phone', () => {
  it('matches the design at the size it was drawn', () => {
    // Given the phone the design was drawn on

    // When the player is laid out
    const layout = playerLayoutFor({
      window: PHONE,
      insets: INSETS,
      windowClass: 'phone',
      panel: null,
    });

    // Then the cover and the rim are where they were drawn
    expect(layout.cover).toEqual({ left: 37, top: 92, size: 337, radius: 22 });
    expect(layout.horizonTop).toBe(602);
  });

  it('lowers the record and shrinks the cover for lyrics', () => {
    // Given a phone

    // When lyrics are open
    const layout = playerLayoutFor({
      window: PHONE,
      insets: INSETS,
      windowClass: 'phone',
      panel: 'lyrics',
    });

    // Then the cover is a small one in the strip and the rim is lower
    expect(layout.cover).toEqual({ left: 20, top: 88, size: 52, radius: 10 });
    expect(layout.horizonTop).toBe(690);
    expect(layout.title.isCompact).toBe(true);
  });

  it('keeps its buttons above a tall system bar', () => {
    // Given a phone with three system buttons along the bottom

    // When the player is laid out
    const layout = playerLayoutFor({
      window: PHONE,
      insets: { top: 34, bottom: 48 },
      windowClass: 'phone',
      panel: null,
    });

    // Then everything at the bottom moves up together
    expect(layout.pillsBottom).toBe(67);
    expect(layout.horizonTop).toBe(602 - 33);
  });

  it('shrinks the cover on a small phone so the name stays above the curve', () => {
    // Given a small phone

    // When the player is laid out
    const layout = playerLayoutFor({
      window: { width: 360, height: 640 },
      insets: { top: 24, bottom: 0 },
      windowClass: 'phone',
      panel: null,
    });

    // Then the song's name still ends well above the curve
    expect(layout.cover.size).toBeLessThan(200);
    expect(bottomOf(layout.title)).toBeLessThan(layout.horizonTop - 24);
    expect(layout.title.lines).toBe(1);
  });

  it('gives a long song title a second line when there is room above the curve', () => {
    // Given a phone with room to spare under the cover

    // When the player is laid out
    const layout = playerLayoutFor({
      window: PHONE,
      insets: INSETS,
      windowClass: 'phone',
      panel: null,
    });

    // Then the title may take two lines and still ends above the curve
    expect(layout.title.lines).toBe(2);
    expect(bottomOf(layout.title)).toBeLessThan(layout.horizonTop - 24);
  });
});

describe('playerLayoutFor on wide screens', () => {
  it('puts lyrics beside the cover on a foldable', () => {
    // Given an open foldable

    // When lyrics are open
    const { cover, panel } = playerLayoutFor({
      window: FOLDABLE,
      insets: INSETS,
      windowClass: 'medium',
      panel: 'lyrics',
    });

    // Then the lyrics start to the right of the cover
    expect(cover.size).toBe(296);
    expect(panel.left).toBeGreaterThan(cover.left + cover.size);
  });

  it('stacks lyrics under a small cover on a tall tablet', () => {
    // Given an upright tablet

    // When lyrics are open
    const { cover, panel } = playerLayoutFor({
      window: TABLET,
      insets: INSETS,
      windowClass: 'medium',
      panel: 'lyrics',
    });

    // Then the lyrics run the full width below it
    expect(cover.size).toBe(112);
    expect(panel.top).toBeGreaterThan(cover.top + cover.size);
    expect(panel.width).toBe(720);
  });

  it('groups the controls in the middle 400', () => {
    // Given an open foldable

    // When the player is laid out
    const { controls } = playerLayoutFor({
      window: FOLDABLE,
      insets: INSETS,
      windowClass: 'medium',
      panel: null,
    });

    // Then the controls are 400 wide and centred
    expect(controls.left).toBe(160);
    expect(controls.width).toBe(400);
  });
});
