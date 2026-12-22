import { describe, expect, it } from 'bun:test';

import { miniCoverFrame, miniPlayerFrame, panelCoverFrame } from './small-player-frames';

describe('small player frames', () => {
  it('floats the pill above the nav, inside the page margins', () => {
    // Given a phone with a nav 100 tall
    const dock = { left: 0, right: 0, nav: 100, player: 88 };

    // When the mini player is placed
    const frame = miniPlayerFrame({ width: 411, height: 890 }, dock);

    // Then it keeps 20 at the sides and 22 above the nav
    expect(frame).toEqual({ left: 20, bottom: 122, width: 371 });
  });

  it('does not stretch across a foldable', () => {
    // Given an open foldable with the nav at its left
    const dock = { left: 120, right: 0, nav: 0, player: 88 };

    // When the mini player is placed
    const frame = miniPlayerFrame({ width: 840, height: 820 }, dock);

    // Then it starts after the nav and stops at 560
    expect(frame).toEqual({ left: 140, bottom: 22, width: 560 });
  });

  it('starts the growing cover exactly on the one in the pill', () => {
    // Given a phone with a nav 100 tall
    const dock = { left: 0, right: 0, nav: 100, player: 88 };

    // When the cover's starting place is worked out
    const frame = miniCoverFrame({ width: 411, height: 890 }, dock);

    // Then it is centred in the pill's height, 12 from its left
    expect(frame).toEqual({ left: 32, top: 890 - 122 - 66 + 12, size: 42, radius: 21 });
  });

  it('starts the growing cover on the record label of the side panel', () => {
    // Given a large tablet

    // When the cover's starting place is worked out
    const frame = panelCoverFrame({ width: 1280, height: 800 }, 34);

    // Then it is in the middle of the panel's record
    expect(frame.left + frame.size / 2).toBe(1280 - 16 - 165);
    expect(frame.top + frame.size / 2).toBe(40 + 22 + 126);
  });
});
