import { describe, expect, it } from 'bun:test';

import { getLibraryViews, LibraryView, parseLibraryView, resolveLibraryView } from './library-view';

describe('getLibraryViews', () => {
  it('offers tracks, albums and artists for a server source', () => {
    // Given a Jellyfin source

    // When its browsable views are listed
    const views = getLibraryViews('jellyfin');

    // Then all three views are offered in menu order
    expect(views).toEqual([LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists]);
  });

  it('offers no view choice for local files', () => {
    // Given the local source, which has no album or artist metadata

    // When its browsable views are listed
    const views = getLibraryViews('local');

    // Then there is nothing to choose between
    expect(views).toEqual([]);
  });
});

describe('resolveLibraryView', () => {
  it('keeps the chosen view when the source supports it', () => {
    // Given albums chosen on a Subsonic source

    // When the view is resolved
    const view = resolveLibraryView(LibraryView.Albums, 'subsonic');

    // Then albums stay selected
    expect(view).toBe(LibraryView.Albums);
  });

  it('falls back to tracks when the source cannot browse the chosen view', () => {
    // Given artists chosen while the local source is active

    // When the view is resolved
    const view = resolveLibraryView(LibraryView.Artists, 'local');

    // Then the track list is shown
    expect(view).toBe(LibraryView.Tracks);
  });
});

describe('parseLibraryView', () => {
  it('reads a stored view', () => {
    // Given a stored albums view

    // When it is parsed
    const view = parseLibraryView('albums');

    // Then it is the albums view
    expect(view).toBe(LibraryView.Albums);
  });

  it('falls back to tracks for a missing or unknown value', () => {
    // Given nothing stored and an unknown stored value

    // When each is parsed
    const views = [parseLibraryView(null), parseLibraryView('genres')];

    // Then both fall back to tracks
    expect(views).toEqual([LibraryView.Tracks, LibraryView.Tracks]);
  });
});
