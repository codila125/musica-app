import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';

import { ListLoadState } from './ListLoadState';

const NOTHING = (): void => undefined;

describe('ListLoadState', () => {
  it('shows the shape of a list while it loads', () => {
    // Given a list that is loading
    render(
      <ListLoadState isLoading error={null} onRetry={NOTHING}>
        <Text>The list</Text>
      </ListLoadState>,
    );

    // When the page is read
    const placeholder = screen.getByLabelText('Loading');

    // Then it stands in for the list
    expect(placeholder).toBeTruthy();
    expect(screen.queryByText('The list')).toBeNull();
  });

  it('offers another try when the library can’t load', () => {
    // Given a list that failed to load
    const handleRetry = mock();
    render(
      <ListLoadState isLoading={false} error="timeout" onRetry={handleRetry}>
        <Text>The list</Text>
      </ListLoadState>,
    );
    expect(screen.getByText('Can’t load your library')).toBeTruthy();

    // When the listener tries again
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Then the list is asked for again
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  it('says what failed in the page’s own words and keeps its way back', () => {
    // Given an album page that failed to load
    render(
      <ListLoadState
        isLoading={false}
        error="timeout"
        errorTitle="Can’t load this album"
        errorHeader={<Text>Back</Text>}
        onRetry={NOTHING}
      >
        <Text>The list</Text>
      </ListLoadState>,
    );

    // When the page is read
    const title = screen.getByText('Can’t load this album');

    // Then it names the album and can be left
    expect(title).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
  });

  it('shows the list once it has loaded', () => {
    // Given a list that has loaded
    render(
      <ListLoadState isLoading={false} error={null} onRetry={NOTHING}>
        <Text>The list</Text>
      </ListLoadState>,
    );

    // When the page is read
    const list = screen.getByText('The list');

    // Then it is the list
    expect(list).toBeTruthy();
  });
});
