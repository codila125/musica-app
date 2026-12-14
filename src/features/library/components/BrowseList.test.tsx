import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { BrowseRow } from '@/features/library/browse-rows';
import { BrowseList } from './BrowseList';

const ROWS: readonly BrowseRow[] = [
  { id: 'album-1', title: 'Blue', subtitle: 'Joni Mitchell · 1971' },
  { id: 'album-2', title: 'Court and Spark' },
];

describe('BrowseList', () => {
  it('shows each row with its subtitle', () => {
    // Given two album rows, one with a subtitle

    // When the list renders
    render(
      <BrowseList
        rows={ROWS}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        emptyLabel="No albums found"
        onPressRow={() => {}}
      />,
    );

    // Then both titles and the subtitle are visible
    expect(screen.getByText('Blue')).toBeTruthy();
    expect(screen.getByText('Joni Mitchell · 1971')).toBeTruthy();
    expect(screen.getByText('Court and Spark')).toBeTruthy();
  });

  it('reports the pressed row', () => {
    // Given the album rows
    let pressed: BrowseRow | undefined;
    render(
      <BrowseList
        rows={ROWS}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        emptyLabel="No albums found"
        onPressRow={(row) => {
          pressed = row;
        }}
      />,
    );

    // When the second album is pressed
    fireEvent.click(screen.getByText('Court and Spark'));

    // Then that row is reported
    expect(pressed?.id).toBe('album-2');
  });

  it('shows the empty label when there are no rows', () => {
    // Given no rows

    // When the list renders
    render(
      <BrowseList
        rows={[]}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        emptyLabel="No artists found"
        onPressRow={() => {}}
      />,
    );

    // Then the empty label is shown
    expect(screen.getByText('No artists found')).toBeTruthy();
  });
});
