import { describe, expect, it } from 'bun:test';

import { parseBrowseTarget } from './browse-target';

describe('parseBrowseTarget', () => {
  it('reads a server source, id and name from route params', () => {
    // Given params for a Jellyfin album

    // When they are parsed
    const target = parseBrowseTarget({ source: 'jellyfin', id: 'album-1', name: 'Blue' });

    // Then the target names that album
    expect(target).toEqual({ source: 'jellyfin', id: 'album-1', name: 'Blue' });
  });

  it('rejects the local source, which cannot be browsed by album or artist', () => {
    // Given params naming the local source

    // When they are parsed
    const target = parseBrowseTarget({ source: 'local', id: 'album-1', name: 'Blue' });

    // Then there is no target
    expect(target).toBeNull();
  });

  it('rejects params without an id', () => {
    // Given params missing the id

    // When they are parsed
    const target = parseBrowseTarget({ source: 'subsonic', name: 'Blue' });

    // Then there is no target
    expect(target).toBeNull();
  });

  it('uses an empty name when none is given', () => {
    // Given params without a name

    // When they are parsed
    const target = parseBrowseTarget({ source: 'subsonic', id: 'ar-1' });

    // Then the target has an empty name
    expect(target).toEqual({ source: 'subsonic', id: 'ar-1', name: '' });
  });
});
