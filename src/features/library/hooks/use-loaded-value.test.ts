import { describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { useLoadedValue, type ValueLoader } from './use-loaded-value';

silenceExpectedWarnings();

const LOAD_ERROR = 'Could not load.';

describe('useLoadedValue', () => {
  it('holds the loaded value once it arrives', async () => {
    // Given a loader for one value
    const load: ValueLoader<{ readonly name: string }> = async () => ({ name: 'Nina' });

    // When the value loads
    const { result } = renderHook(() => useLoadedValue(load, LOAD_ERROR));

    // Then the value is available and loading has finished
    await waitFor(() => expect(result.current.value).toEqual({ name: 'Nina' }));
    expect(result.current.isLoading).toBe(false);
  });

  it('has no value while idle', () => {
    // Given no loader

    // When the hook renders
    const { result } = renderHook(() => useLoadedValue(null, LOAD_ERROR));

    // Then there is no value and nothing is loading
    expect(result.current.value).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('shows the error and loads again on retry', async () => {
    // Given a loader that fails once
    let calls = 0;
    const load: ValueLoader<string> = async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return 'ready';
    };
    const { result } = renderHook(() => useLoadedValue(load, LOAD_ERROR));
    await waitFor(() => expect(result.current.error).toBe(LOAD_ERROR));

    // When the load is retried
    act(() => result.current.retry());

    // Then the value loads
    await waitFor(() => expect(result.current.value).toBe('ready'));
  });
});
