import { describe, expect, it, mock } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

type NativeTabsProps = {
  readonly children?: ReactNode;
};

type TriggerProps = {
  readonly children?: ReactNode;
  readonly name: string;
};

type IconProps = {
  readonly sf?: string;
  readonly md?: string;
};

function MockNativeTabs({ children }: NativeTabsProps): ReactElement {
  return <div>{children}</div>;
}

function MockTrigger({ children, name }: TriggerProps): ReactElement {
  return <div data-testid={`trigger-${name}`}>{children}</div>;
}

function MockIcon({ sf, md }: IconProps): ReactElement {
  return <span data-testid="native-tab-icon" data-sf={sf} data-md={md} />;
}

function MockLabel({ children }: NativeTabsProps): ReactElement {
  return <span>{children}</span>;
}

const Trigger = Object.assign(MockTrigger, { Icon: MockIcon, Label: MockLabel });
const NativeTabs = Object.assign(MockNativeTabs, { Trigger });

// The real module cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router/native-tabs', () => ({ NativeTabs }));

const { AppTabs } = await import('./AppTabs');

describe('AppTabs', () => {
  it('uses the native home icon for the Home tab', () => {
    // Given the app tab bar

    // When the tabs are rendered
    render(<AppTabs />);
    const homeIcon = screen.getAllByTestId('native-tab-icon')[0];

    // Then Home uses the platform-native house symbols
    expect(homeIcon?.getAttribute('data-sf')).toBe('house.fill');
    expect(homeIcon?.getAttribute('data-md')).toBe('home');
  });
});
