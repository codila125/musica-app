import { describe, expect, it } from 'bun:test';

import { browseHref } from './browse-route';

describe('browseHref', () => {
  it('points at the album route with the target as params', () => {
    // Given a Subsonic album

    // When its route is built
    const href = browseHref('album', { source: 'subsonic', id: 'al-1', name: 'Blue' });

    // Then it names the album route and carries the target
    expect(href as unknown).toEqual({
      pathname: '/album',
      params: { source: 'subsonic', id: 'al-1', name: 'Blue' },
    });
  });
});
