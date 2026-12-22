import { describe, expect, it, mock } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

import { makeExpoRouterMock } from './expo-router.test-support';

type ScreenProps = { readonly name: string; readonly options: { readonly title: string } };

function MockTabs({ children }: { readonly children?: ReactNode }): ReactElement {
  return <div>{children}</div>;
}

function MockScreen({ name, options }: ScreenProps): ReactElement {
  return <div data-testid={name}>{options.title}</div>;
}

// The real module cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router', () => makeExpoRouterMock());
mock.module('expo-router/js-tabs', () => ({
  Tabs: Object.assign(MockTabs, { Screen: MockScreen }),
}));

const { AppTabs } = await import('./AppTabs');

describe('AppTabs', () => {
  it('opens each tab at its own route', () => {
    // Given the four tabs of the app

    // When they are rendered
    render(<AppTabs isLaunchOver />);

    // Then every route has its tab
    expect(screen.getByTestId('(home)').textContent).toBe('Home');
    expect(screen.getByTestId('offline').textContent).toBe('Offline');
    expect(screen.getByTestId('playlists').textContent).toBe('Playlists');
    expect(screen.getByTestId('settings').textContent).toBe('Settings');
  });
});
