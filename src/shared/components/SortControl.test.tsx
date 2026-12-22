import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { SortDirection, type SortSelection, TrackSort } from '@/shared/types/track-sort';

import { SortControl } from './SortControl';

const TITLE_ORDER: SortSelection = {
  sort: TrackSort.Alphabetical,
  direction: SortDirection.Ascending,
};

describe('SortControl', () => {
  it('names the current order', () => {
    // Given songs ordered by the longest first
    const selection = { sort: TrackSort.Length, direction: SortDirection.Descending };

    // When the control renders
    render(<SortControl selection={selection} onSelect={() => {}} />);

    // Then the order is written on it and said by screen readers
    expect(screen.getByText('Longest')).toBeTruthy();
    expect(screen.getByLabelText('Sort songs, currently Longest')).toBeTruthy();
  });

  it('marks only the current order in the sheet', () => {
    // Given songs ordered by title
    render(<SortControl selection={TITLE_ORDER} onSelect={() => {}} />);

    // When the sheet opens
    fireEvent.click(screen.getByTestId('sort-button'));

    // Then A–Z is the one checked choice
    const checked = screen
      .getAllByRole('radio')
      .filter((choice) => choice.getAttribute('aria-checked') === 'true');
    expect(checked.map((choice) => choice.getAttribute('aria-label'))).toEqual(['A–Z']);
  });

  it('reports the chosen order and closes', () => {
    // Given the open sheet
    let chosen: SortSelection | undefined;
    render(<SortControl selection={TITLE_ORDER} onSelect={(selection) => (chosen = selection)} />);
    fireEvent.click(screen.getByTestId('sort-button'));

    // When the newest songs are asked for
    fireEvent.click(screen.getByLabelText('Newest'));

    // Then that order is reported and the sheet is gone
    expect(chosen).toEqual({ sort: TrackSort.Date, direction: SortDirection.Descending });
    expect(screen.queryByText('Sort songs')).toBeNull();
  });
});
