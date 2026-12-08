import { afterEach, describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { PassthroughThemeProvider } from '@/app-shell/theme-provider.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

type ScreenBehaviour = { shouldThrow: boolean; error: unknown };

const screenBehaviour: ScreenBehaviour = { shouldThrow: false, error: undefined };

function ScreenUnderTest(): ReactElement {
  if (screenBehaviour.shouldThrow) throw screenBehaviour.error;
  return <Text>Home screen</Text>;
}

function Nothing(): null {
  return null;
}

const NativeTabs = Object.assign(ScreenUnderTest, {
  Trigger: Object.assign(Nothing, { Icon: Nothing, Label: Nothing }),
});

// The real modules cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router', () => ({
  ThemeProvider: PassthroughThemeProvider,
}));
mock.module('expo-router/native-tabs', () => ({ NativeTabs }));
// react-native-web has no Appearance.setColorScheme, which the remounted shell calls in an effect.
await mockModuleForFile('@/lib/appearance', () => ({ setNativeAppearance: () => undefined }));

const { default: RootLayout } = await import('@/app/_layout');

function makeScreenThrow(error: unknown): void {
  screenBehaviour.shouldThrow = true;
  screenBehaviour.error = error;
}

afterEach(() => {
  screenBehaviour.shouldThrow = false;
  screenBehaviour.error = undefined;
});

describe('RootLayout', () => {
  it('shows the error screen when a non-Error value is thrown while rendering', () => {
    // Given a screen that throws a plain string while rendering
    makeScreenThrow('boom');

    // When the root layout renders
    render(<RootLayout />);

    // Then the error screen replaces the routes
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  it('renders the routes again when Try again is pressed and the screen no longer throws', () => {
    // Given the error screen is showing for a throwing screen
    makeScreenThrow(new Error('boom'));
    render(<RootLayout />);
    screenBehaviour.shouldThrow = false;

    // When Try again is pressed
    fireEvent.click(screen.getByText('Try again'));

    // Then the normal screen is back and the heading is gone
    expect(screen.getByText('Home screen')).toBeTruthy();
    expect(screen.queryByText('Something went wrong')).toBeNull();
  });

  it('shows the error screen again when Try again is pressed and the screen still throws', () => {
    // Given the error screen is showing for a throwing screen
    makeScreenThrow(new Error('boom'));
    render(<RootLayout />);

    // When Try again is pressed while the screen still throws
    fireEvent.click(screen.getByText('Try again'));

    // Then the error screen is shown again
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });
});
