import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { SORT_OPTIONS, SortDirection, TrackSort } from '../sort.service';
import type { SortSelection } from '../sort.service';
import { SortButton } from './SortButton';

describe('SortButton', () => {
  it('renders a native trigger and reports the selected direction', () => {
    // Given a sort button using alphabetical order
    let selectedSelection: SortSelection | undefined;
    render(
      <SortButton
        options={SORT_OPTIONS}
        onSelect={(selection) => {
          selectedSelection = selection;
        }}
      />,
    );

    // When the native menu selects descending date order
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    fireEvent.click(screen.getAllByText('Date')[1]);

    // Then the complete sort selection is reported
    expect(selectedSelection).toEqual({
      sort: TrackSort.Date,
      direction: SortDirection.Descending,
    });
  });
});
