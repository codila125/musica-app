import { afterEach, describe, expect, it, mock } from 'bun:test';
import { waitFor } from '@testing-library/react';

import { dismissNotice, getNotice } from '@/shared/overlays/notice.store';

import { setFavoriteWithNotice } from './set-favorite-with-notice';

afterEach(() => {
  dismissNotice(getNotice()?.id ?? 0);
});

describe('setFavoriteWithNotice', () => {
  it('stays quiet when the favorite changes', async () => {
    // Given a favorite change that succeeds
    const setFavorite = mock(async () => true);

    // When a track is favorited
    setFavoriteWithNotice(setFavorite, 'track-1', true);

    // Then the change is requested and nothing is shown
    await waitFor(() => expect(setFavorite).toHaveBeenCalledWith('track-1', true));
    expect(getNotice()).toBeNull();
  });

  it('says so when the favorite could not be changed', async () => {
    // Given a favorite change that fails
    const setFavorite = mock(async () => false);

    // When a track is unfavorited
    setFavoriteWithNotice(setFavorite, 'track-1', false);

    // Then the listener is told it did not stick
    await waitFor(() => expect(getNotice()?.title).toBe('Couldn’t update your Favorites'));
  });
});
