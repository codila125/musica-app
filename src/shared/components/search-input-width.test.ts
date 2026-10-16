import { describe, expect, it } from 'bun:test';
import { searchInputWidthFor } from './search-input-width';

describe('searchInputWidthFor', () => {
  it('rounds down to whole points on fractional-density screens', () => {
    // Given an Android phone whose window is 411.43dp wide
    const windowWidth = 411.42857142857144;

    // When the expanded search width is computed
    const width = searchInputWidthFor(windowWidth);

    // Then it is a whole number Compose size modifiers accept
    expect(Number.isInteger(width)).toBe(true);
    expect(width).toBe(235);
  });

  it('never shrinks below the minimum usable width', () => {
    // Given a very narrow window
    const windowWidth = 200;

    // When the expanded search width is computed
    const width = searchInputWidthFor(windowWidth);

    // Then the field keeps its minimum width
    expect(width).toBe(120);
  });
});
