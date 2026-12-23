import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from 'bun:test';
import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Animated } from 'react-native';

import { spyOnAppState } from '@/shared/hooks/app-state.test-support';

import { AmbientMotionScope, useAmbientLoop, useIsAmbientMotionSeen } from './ambient-motion';

const { changeState, restore } = spyOnAppState();
afterAll(restore);

function Probe(): ReactElement {
  return <span>{useIsAmbientMotionSeen() ? 'moving' : 'still'}</span>;
}

/** Where a loop has moved to after each of these waits, or null while it has not moved. */
function placesAfter(
  loop: { readonly current: Animated.Value },
  waitsMs: readonly number[],
): readonly (number | null)[] {
  let place: number | null = null;
  const listener = loop.current.addListener(({ value }) => {
    place = value;
  });
  const places = waitsMs.map((waitMs) => {
    act(() => jest.advanceTimersByTime(waitMs));
    return place;
  });
  loop.current.removeListener(listener);
  return places;
}

describe('useAmbientLoop', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('moves ten times a second, so most frames draw nothing', () => {
    // Given a loop of one second
    const { result } = renderHook(() => useAmbientLoop(true, 1000));

    // When it is looked at within a step, after it, and after a whole second
    const places = placesAfter(result, [90, 20, 800]);

    // Then it only moved at the steps
    expect(places).toEqual([null, expect.closeTo(0.1), expect.closeTo(0.9)]);
  });

  it('starts over at the end', () => {
    // Given a loop of one second
    const { result } = renderHook(() => useAmbientLoop(true, 1000));

    // When a little more than a second passes
    const [place] = placesAfter(result, [1110]);

    // Then it is near its start again
    expect(place).toBeCloseTo(0.1);
  });

  it('stays where it is while the app is in the background', () => {
    // Given a loop that has moved
    const { result } = renderHook(() => useAmbientLoop(true, 1000));
    const [before] = placesAfter(result, [110]);

    // When the app goes to the background for a while
    act(() => changeState('background'));
    const [hidden] = placesAfter(result, [500]);

    // Then it has not moved, and does again once the app is back
    act(() => changeState('active'));
    const [after] = placesAfter(result, [110]);
    expect([before, hidden, after]).toEqual([expect.closeTo(0.1), null, expect.closeTo(0.2)]);
  });
});

describe('AmbientMotionScope', () => {
  it('stills everything inside a part of the app nobody can see', async () => {
    // Given a visible page inside a hidden part of the app

    // When it is shown
    render(
      <AmbientMotionScope isSeen={false}>
        <AmbientMotionScope isSeen>
          <Probe />
        </AmbientMotionScope>
      </AmbientMotionScope>,
    );

    // Then nothing in it moves
    expect(screen.getByText('still')).toBeTruthy();
  });
});
