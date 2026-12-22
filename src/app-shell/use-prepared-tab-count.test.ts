import { afterEach, beforeEach, describe, expect, it, jest } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { usePreparedTabCount } from './use-prepared-tab-count';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('usePreparedTabCount', () => {
  it('leaves the opening alone', () => {
    // Given the launch animation is still on
    const { result } = renderHook(() => usePreparedTabCount(false, 4));

    // When time passes
    act(() => jest.advanceTimersByTime(5000));

    // Then only the open tab is there
    expect(result.current).toBe(1);
  });

  it('prepares the tabs one at a time once the opening is over', () => {
    // Given the opening is over
    const { result } = renderHook(() => usePreparedTabCount(true, 4));

    // When there has been time for one, and then for all of them
    act(() => jest.advanceTimersByTime(1000));
    const countAfterOne = result.current;
    act(() => jest.advanceTimersByTime(1000));
    act(() => jest.advanceTimersByTime(1000));
    act(() => jest.advanceTimersByTime(1000));

    // Then they came one by one, and it stops at the last
    expect(countAfterOne).toBe(2);
    expect(result.current).toBe(4);
  });
});
