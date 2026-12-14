import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SortSelection } from '@/features/home/sort.service';
import { SORT_OPTIONS, SortDirection, TrackSort } from '@/features/home/sort.service';
import { LibraryView } from '@/features/library/library-view';
import { SortButton } from './SortButton';

describe('SortButton', () => {
  it('renders a native trigger and reports the selected direction', () => {
    // Given a sort button using alphabetical order
    let selectedSelection: SortSelection | undefined;
    render(
      <SortButton
        options={SORT_OPTIONS}
        selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Ascending }}
        dateLabel="Date added"
        onSelect={(selection) => {
          selectedSelection = selection;
        }}
      />,
    );

    // When the native menu selects descending date order
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    fireEvent.click(screen.getByText('Date added · Newest first'));

    // Then the complete sort selection is reported
    expect(selectedSelection).toEqual({
      sort: TrackSort.Date,
      direction: SortDirection.Descending,
    });
  });

  it('shows explicit menu labels', () => {
    // Given a sort button using reverse title order
    render(
      <SortButton
        options={SORT_OPTIONS}
        selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Descending }}
        dateLabel="Date added"
        onSelect={() => {}}
      />,
    );

    // When the sort control renders

    // Then the active order and readable menu labels are visible
    expect(screen.getByText('Date added · Newest first')).toBeTruthy();
    expect(screen.getByText('Title · Z–A')).toBeTruthy();
  });

  it('uses a compact action-menu trigger', () => {
    // Given a sort button with an active order
    render(
      <SortButton
        options={SORT_OPTIONS}
        selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Descending }}
        dateLabel="Date added"
        onSelect={() => {}}
      />,
    );

    // When the sort trigger renders

    // Then it presents the three-dot action menu without exposing the sort as a pill label
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    expect(screen.queryByLabelText('Sort: Z–A')).toBeNull();
  });
});

describe('SortButton view section', () => {
  it('reports the chosen library view', () => {
    // Given a menu offering tracks, albums and artists with tracks selected
    let chosenView: LibraryView | undefined;
    render(
      <SortButton
        options={SORT_OPTIONS}
        selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Ascending }}
        dateLabel="Date added"
        onSelect={() => {}}
        viewMenu={{
          views: [LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists],
          selection: LibraryView.Tracks,
          onSelect: (view) => {
            chosenView = view;
          },
        }}
      />,
    );

    // When Albums is chosen from the menu
    fireEvent.click(screen.getByText('Albums'));

    // Then the albums view is reported
    expect(chosenView).toBe(LibraryView.Albums);
  });

  it('marks the current view as selected', () => {
    // Given a menu with the artists view selected
    render(
      <SortButton
        options={[]}
        selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Ascending }}
        dateLabel="Date added"
        onSelect={() => {}}
        viewMenu={{
          views: [LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists],
          selection: LibraryView.Artists,
          onSelect: () => {},
        }}
      />,
    );

    // When the menu renders

    // Then only Artists is announced as selected
    expect(screen.getByLabelText('Artists, selected')).toBeTruthy();
    expect(screen.queryByLabelText('Albums, selected')).toBeNull();
  });
});
