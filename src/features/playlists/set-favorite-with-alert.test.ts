import { afterAll, afterEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { waitFor } from '@testing-library/react';
import { Alert } from 'react-native';

import { setFavoriteWithAlert } from './set-favorite-with-alert';

const alertSpy = spyOn(Alert, 'alert').mockImplementation(() => {});

afterEach(() => {
  alertSpy.mockClear();
});

afterAll(() => {
  alertSpy.mockRestore();
});

describe('setFavoriteWithAlert', () => {
  it('stays quiet when the favorite changes', async () => {
    // Given a favorite change that succeeds
    const setFavorite = mock(async () => true);

    // When a track is favorited
    setFavoriteWithAlert(setFavorite, 'track-1', true);

    // Then the change is requested and no alert is shown
    await waitFor(() => expect(setFavorite).toHaveBeenCalledWith('track-1', true));
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('alerts when the favorite could not be changed', async () => {
    // Given a favorite change that fails
    const setFavorite = mock(async () => false);

    // When a track is unfavorited
    setFavoriteWithAlert(setFavorite, 'track-1', false);

    // Then the listener is told it did not stick
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith('Favorites', 'Could not update this favorite.'),
    );
  });
});
