import { afterAll, describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { spyOnAppState } from './app-state.test-support';
import { useWhileVisible } from './use-while-visible';

const { changeState, restore } = spyOnAppState();
afterAll(restore);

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
