import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactElement } from 'react';
import { Text } from 'react-native';

import type { BrowseRow } from '@/features/library/browse-rows';

import { BrowseList } from './BrowseList';

const ROWS: readonly BrowseRow[] = [
  { id: 'album-1', title: 'Blue', subtitle: 'Joni Mitchell · 1971' },
  { id: 'album-2', title: 'Court and Spark' },
];
const NOTHING = (): void => {};

function makeList(overrides: Partial<ComponentProps<typeof BrowseList>> = {}): ReactElement {
  return (
    <BrowseList
      view="albums"
      rows={ROWS}
      pageWidth={411}
      isLoading={false}
      isLoadingMore={false}
      hasMore={false}
      onLoadMore={NOTHING}
      onPressRow={NOTHING}
      ListEmptyComponent={<Text>Nothing here</Text>}
      {...overrides}
    />
  );
}

describe('BrowseList', () => {
  it('shows each album with its artist', () => {
    // Given two albums, one with an artist

    // When the list renders
    render(makeList());

    // Then both names and the artist are visible
    expect(screen.getByText('Blue')).toBeTruthy();
    expect(screen.getByText('Joni Mitchell · 1971')).toBeTruthy();
    expect(screen.getByText('Court and Spark')).toBeTruthy();
  });

  it('reports the pressed album', () => {
    // Given the albums
    let pressed: BrowseRow | undefined;
    render(
      makeList({
        onPressRow: (row) => {
          pressed = row;
        },
      }),
    );

    // When the second album is pressed
    fireEvent.click(screen.getByText('Court and Spark'));

    // Then that album is reported
    expect(pressed?.id).toBe('album-2');
  });

  it('shows the initials of an artist without a picture', () => {
    // Given an artist without a picture
    const rows = [{ id: 'artist-1', title: 'Nina Simone' }];

    // When the artists are listed
    render(makeList({ view: 'artists', rows }));

    // Then their initials stand in for it
    expect(screen.getByText('NS')).toBeTruthy();
    expect(screen.getByLabelText('Nina Simone')).toBeTruthy();
  });

  it('shows the shape of the grid while it loads', () => {
    // Given albums that are still loading

    // When the list renders
    render(makeList({ rows: [], isLoading: true }));

    // Then it says so instead of claiming there are none
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Nothing here')).toBeNull();
  });

  it('shows the empty message when there are no rows', () => {
    // Given no albums

    // When the list renders
    render(makeList({ rows: [] }));

    // Then the message is shown
    expect(screen.getByText('Nothing here')).toBeTruthy();
  });
});
