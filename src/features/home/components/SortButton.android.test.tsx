import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { SORT_OPTIONS, SortDirection, TrackSort } from '@/features/home/sort.service';
import { LibraryView } from '@/features/library/library-view';
import { COMPOSE_STUBS } from '@/lib/jetpack-compose.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

type SlotProps = { readonly children?: ReactNode };

function MockSlot({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function MockDropdownMenuItem({
  children,
  onClick,
}: SlotProps & { readonly onClick?: () => void }): ReactElement {
  return (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  );
}

function MockIcon({ contentDescription }: { readonly contentDescription?: string }): ReactElement {
  return <span>{contentDescription}</span>;
}

const DropdownMenu = Object.assign(MockSlot, { Trigger: MockSlot, Items: MockSlot });
const DropdownMenuItem = Object.assign(MockDropdownMenuItem, {
  Text: MockSlot,
  TrailingIcon: MockSlot,
});

await mockModuleForFile('@expo/material-symbols/check.xml', () => ({ default: 'check' }));
await mockModuleForFile('@expo/material-symbols/more_horiz.xml', () => ({ default: 'more' }));
// The real module cannot load under Bun, so there is nothing to restore after this file.
mock.module('@expo/ui/jetpack-compose', () => ({
  ...COMPOSE_STUBS,
  DropdownMenu,
  DropdownMenuItem,
  FilledIconButton: MockSlot,
  HorizontalDivider: () => <hr />,
  Icon: MockIcon,
  Text: MockSlot,
}));
await mockModuleForFile('@expo/ui/jetpack-compose/modifiers', () => ({
  size: () => ({}),
  testID: () => ({}),
}));

const { SortButton } = await import('./SortButton.android');

function renderWithViews(onSelectView: (view: LibraryView) => void = () => {}): void {
  render(
    <SortButton
      options={SORT_OPTIONS}
      selection={{ sort: TrackSort.Alphabetical, direction: SortDirection.Ascending }}
      dateLabel="Date added"
      onSelect={() => {}}
      viewMenu={{
        views: [LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists],
        selection: LibraryView.Albums,
        onSelect: onSelectView,
      }}
    />,
  );
}

describe('Android SortButton view section', () => {
  it('reports the chosen library view', () => {
    // Given a menu offering the three library views
    let chosenView: LibraryView | undefined;
    renderWithViews((view) => {
      chosenView = view;
    });

    // When Artists is chosen
    fireEvent.click(screen.getByText('Artists'));

    // Then the artists view is reported
    expect(chosenView).toBe(LibraryView.Artists);
  });

  it('separates the views from the sort options', () => {
    // Given a menu offering views and sort options
    renderWithViews();

    // When the menu renders

    // Then a divider sits between the two groups
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });
});
