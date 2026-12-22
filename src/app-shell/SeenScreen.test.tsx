import { describe, expect, it, mock } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import { useIsAmbientMotionSeen } from '@/shared/motion/ambient-motion';

import { makeExpoRouterMock } from './expo-router.test-support';

let isFocused = true;
mock.module('expo-router', () => makeExpoRouterMock({ isFocused: () => isFocused }));

const { SeenScreen } = await import('./SeenScreen');

function Probe(): ReactElement {
  return <span>{useIsAmbientMotionSeen() ? 'moving' : 'still'}</span>;
}

describe('SeenScreen', () => {
  it('stills the decorations of a screen in the background', () => {
    // Given a screen the listener is on
    const page = (
      <SeenScreen>
        <Probe />
      </SeenScreen>
    );
    const { rerender } = render(page);
    expect(screen.getByText('moving')).toBeTruthy();

    // When they go to another tab
    isFocused = false;
    rerender(
      <SeenScreen>
        <Probe />
      </SeenScreen>,
    );

    // Then its decorations stop
    expect(screen.getByText('still')).toBeTruthy();
    isFocused = true;
  });
});
