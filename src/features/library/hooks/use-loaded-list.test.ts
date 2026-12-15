import { describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { type ListLoader, useLoadedList } from './use-loaded-list';

silenceExpectedWarnings();

const LOAD_ERROR = 'Could not load.';

describe('useLoadedList', () => {
  it('loads the whole list at once with nothing more to page', async () => {
    // Given a loader for three items
    const load: ListLoader<string> = async () => ['a', 'b', 'c'];

    // When the list loads
    const { result } = renderHook(() => useLoadedList(load, LOAD_ERROR));

    // Then all items are shown and there is nothing more to load
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b', 'c']));
    expect(result.current.hasMore).toBe(false);
  });

  it('shows the error and loads again on retry', async () => {
    // Given a loader that fails once
    let calls = 0;
    const load: ListLoader<string> = async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return ['a'];
    };
    const { result } = renderHook(() => useLoadedList(load, LOAD_ERROR));
    await waitFor(() => expect(result.current.error).toBe(LOAD_ERROR));

    // When the load is retried
    act(() => result.current.retry());

    // Then the list loads
    await waitFor(() => expect(result.current.items).toEqual(['a']));
  });
});
