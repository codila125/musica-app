import { describe, expect, it } from 'bun:test';

import { browseTitleSize } from './browse-title';

describe('browseTitleSize', () => {
  it('sets short names large', () => {
    // Given a short album name

    // When its size is chosen
    const size = browseTitleSize('÷ (Deluxe)', 'phone');

    // Then it is the largest
    expect(size).toBe('large');
  });

  it('sets longer names smaller', () => {
    // Given a longer name and a very long one
    const names = ['The Miseducation of Lauryn', '20th Century Masters: The Millennium Collection'];

    // When their sizes are chosen
    const sizes = names.map((name) => browseTitleSize(name, 'phone'));

    // Then the longer a name, the smaller it is set
    expect(sizes).toEqual(['medium', 'small']);
  });

  it('sets a short name smaller when one of its words would be broken', () => {
    // Given a name that is one long word

    // When its size is chosen
    const size = browseTitleSize('Donaudampfschifffahrt', 'phone');

    // Then it is set small enough to stay whole
    expect(size).toBe('small');
  });

  it('leaves less room for long words beside the cover of a foldable', () => {
    // Given a name with a word of nine letters

    // When its size is chosen for a phone and a foldable
    const sizes = [
      browseTitleSize('Beautiful Trauma', 'phone'),
      browseTitleSize('Beautiful Trauma', 'medium'),
    ];

    // Then the foldable sets it smaller
    expect(sizes).toEqual(['large', 'medium']);
  });
});
