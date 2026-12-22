import { describe, expect, it } from 'bun:test';

import { LibraryView } from '@/features/library/library-view';

import { emptyLibraryMessage } from './empty-library-message';

const ALL_VIEWS = [LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists];

describe('emptyLibraryMessage', () => {
  it('points to the other views when a search finds nothing', () => {
    // Given a search through a server's songs

    // When it finds nothing
    const message = emptyLibraryMessage({
      view: LibraryView.Tracks,
      views: ALL_VIEWS,
      isSearching: true,
    });

    // Then it says where else to look
    expect(message).toEqual({
      title: 'No songs found',
      message: 'Check the spelling, or look in Albums and Artists.',
    });
  });

  it('names no other views when the source only has songs', () => {
    // Given a search through the phone's own songs

    // When it finds nothing
    const { message } = emptyLibraryMessage({
      view: LibraryView.Tracks,
      views: [],
      isSearching: true,
    });

    // Then only the words can be changed
    expect(message).toBe('Check the spelling, or try another word.');
  });

  it('says a view is empty when nothing was searched for', () => {
    // Given a server without albums

    // When its albums are shown
    const { title } = emptyLibraryMessage({
      view: LibraryView.Albums,
      views: ALL_VIEWS,
      isSearching: false,
    });

    // Then it does not blame a search
    expect(title).toBe('No albums here');
  });
});
