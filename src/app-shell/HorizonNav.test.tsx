import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';

import { HorizonNav } from './HorizonNav';

type NavProps = ComponentProps<typeof HorizonNav>;

const ROUTES = ['(home)', 'offline', 'playlists', 'settings'].map((name) => ({
  key: `${name}-key`,
  name,
}));

function makeNav({ index = 0, isPrevented = false } = {}): {
  readonly props: NavProps;
  readonly navigateToTab: ReturnType<typeof mock>;
  readonly emit: ReturnType<typeof mock>;
} {
  const navigateToTab = mock();
  const emit = mock(() => ({ defaultPrevented: isPrevented }));
  const props = {
    state: { index, routes: ROUTES },
    emitter: { emit },
    navigateToTab,
  } as unknown as NavProps;
  return { props, navigateToTab, emit };
}

describe('HorizonNav', () => {
  it('marks the current tab', () => {
    // Given Offline is open
    const { props } = makeNav({ index: 1 });

    // When the nav shows
    render(<HorizonNav {...props} />);

    // Then only Offline is selected
    expect(screen.getByRole('tab', { name: 'Offline' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected')).toBe('false');
  });

  it('opens another tab when it is pressed', async () => {
    // Given Home is open
    const { props, navigateToTab } = makeNav();
    render(<HorizonNav {...props} />);

    // When Playlists is pressed
    fireEvent.click(screen.getByRole('tab', { name: 'Playlists' }));

    // Then it is current at once, and opens
    expect(screen.getByRole('tab', { name: 'Playlists' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    await waitFor(() => expect(navigateToTab).toHaveBeenCalledWith('playlists-key'));
  });

  it('lets the current tab return to its first page without navigating', () => {
    // Given Home is open
    const { props, navigateToTab, emit } = makeNav();
    render(<HorizonNav {...props} />);

    // When Home is pressed again
    fireEvent.click(screen.getByRole('tab', { name: 'Home' }));

    // Then its stack hears about it and no tab opens
    expect(emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: '(home)-key',
      canPreventDefault: true,
    });
    expect(navigateToTab).not.toHaveBeenCalled();
  });

  it('stays put when a screen handles the press itself', () => {
    // Given a screen that prevents tab presses
    const { props, navigateToTab } = makeNav({ isPrevented: true });
    render(<HorizonNav {...props} />);

    // When another tab is pressed
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));

    // Then nothing opens
    expect(navigateToTab).not.toHaveBeenCalled();
  });
});
