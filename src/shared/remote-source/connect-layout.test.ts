import { describe, expect, it } from 'bun:test';

import { PAGE_MARGIN } from '@/shared/theme';

import { connectSplitFor } from './connect-layout';

describe('connectSplitFor', () => {
  it('keeps the form clear of the sun on every wide window', () => {
    // Given the narrowest and widest windows with the record on its side
    const windows = [{ width: 600 }, { width: 800 }, { width: 1280 }];

    // When they are split
    const gaps = windows.map((window) => {
      const { formLeft, rimPeak, sunSize } = connectSplitFor(window);
      return formLeft + PAGE_MARGIN - (rimPeak + sunSize / 2);
    });

    // Then the fields start well past the sun
    expect(gaps).toEqual([34, 34, 130]);
  });

  it('stops the fields growing on a large tablet', () => {
    // Given a window with room to spare

    // When it is split
    const { formWidth } = connectSplitFor({ width: 1600 });

    // Then the fields keep a comfortable width
    expect(formWidth - PAGE_MARGIN * 2).toBe(460);
  });

  it('ends the fields before the right edge of a foldable', () => {
    // Given an unfolded foldable

    // When it is split
    const { formLeft, formWidth } = connectSplitFor({ width: 720 });

    // Then the fields end 32 before the edge
    expect(720 - (formLeft + formWidth - PAGE_MARGIN)).toBe(32);
  });
});
