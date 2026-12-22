import { describe, expect, it } from 'bun:test';

import { artistInitials } from './artist-initials';

describe('artistInitials', () => {
  it.each([
    ['Aadesh Shrivastava', 'AS'],
    ['A. R. Rahman', 'AR'],
    ['7!!', '7'],
    ['9 nin no Mugiwara no Ichimi', '9n'],
    ['किशोर कुमार', 'कक'],
    ['!!!', ''],
  ])('shortens %s', (name, expected) => {
    // Given an artist's name

    // When it is shortened for a picture
    const initials = artistInitials(name);

    // Then the first letters of its first two words are left
    expect(initials).toBe(expected);
  });
});
