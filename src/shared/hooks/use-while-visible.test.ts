import { afterAll, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';

import { useWhileVisible } from './use-while-visible';

let changeState: (state: AppStateStatus) => void = () => {};
const appStateSpy = spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
  // RN 0.88 types the listener per event name; this spy only serves 'change'.
  changeState = listener as (state: AppStateStatus) => void;
  return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
});

afterAll(() => {
  appStateSpy.mockRestore();
});

describe('useWhileVisible', () => {
  it('holds the value in the background and catches up in front', () => {
    // Given a position that is shown
    const { result, rerender } = renderHook(({ value }) => useWhileVisible(value), {
      initialProps: { value: 1 },
    });

    // When it moves on in the background, and the app then returns
    act(() => changeState('background'));
    rerender({ value: 2 });
    const hidden = result.current;
    act(() => changeState('active'));

    // Then it stood still and is up to date again
    expect(hidden).toBe(1);
    expect(result.current).toBe(2);
  });
});
