import { describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { type PageLoader, usePagedList } from './use-paged-list';

silenceExpectedWarnings();

const PAGE_SIZE = 2;
const LOAD_ERROR = 'Could not load.';

function makeLoader(items: readonly string[]): PageLoader<string> {
  return async ({ offset, limit }) => items.slice(offset, offset + limit);
}

function renderList(loader: PageLoader<string> | null) {
  return renderHook(
    ({ load }: { load: PageLoader<string> | null }) =>
      usePagedList(load, { pageSize: PAGE_SIZE, errorMessage: LOAD_ERROR }),
    { initialProps: { load: loader } },
  );
}

type KeyedList = { readonly load: PageLoader<string>; readonly listKey: string };

function renderKeyedList(initialProps: KeyedList) {
  return renderHook(
    ({ load, listKey }: KeyedList) =>
      usePagedList(load, { pageSize: PAGE_SIZE, errorMessage: LOAD_ERROR, listKey }),
    { initialProps },
  );
}

describe('usePagedList', () => {
  it('loads the first page', async () => {
    // Given a loader with three items
    const { result } = renderList(makeLoader(['a', 'b', 'c']));

    // When the first page settles
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the first full page is shown and more are expected
    expect(result.current.items).toEqual(['a', 'b']);
    expect(result.current.hasMore).toBe(true);
  });

  it('appends the next page and stops after a short page', async () => {
    // Given the first page of three items has loaded
    const { result } = renderList(makeLoader(['a', 'b', 'c']));
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b']));

    // When the next page is requested
    act(() => result.current.loadMore());

    // Then the remaining item is appended and paging ends
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b', 'c']));
    expect(result.current.hasMore).toBe(false);
  });

  it('keeps the loaded items when the next page fails, and can ask for it again', async () => {
    // Given one page loaded, and a server that then fails once
    const items = ['a', 'b', 'c'];
    let requests = 0;
    const { result } = renderList(async ({ offset, limit }) => {
      requests += 1;
      if (requests === 2) throw new Error('offline');
      return items.slice(offset, offset + limit);
    });
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b']));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.hasLoadMoreFailed).toBe(true));
    const kept = result.current;

    // When the page is asked for again
    act(() => result.current.loadMore());

    // Then nothing was lost and the list goes on
    expect(kept.items).toEqual(['a', 'b']);
    expect(kept.error).toBeNull();
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b', 'c']));
  });

  it('stays idle without a loader', () => {
    // Given no loader

    // When the list renders
    const { result } = renderList(null);

    // Then nothing loads
    expect(result.current.isLoading).toBe(false);
    expect(result.current.items).toEqual([]);
  });

  it('shows the error message and recovers after a retry', async () => {
    // Given a loader that fails once
    let calls = 0;
    const { result } = renderList(async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return ['a'];
    });
    await waitFor(() => expect(result.current.error).toBe(LOAD_ERROR));

    // When the load is retried
    act(() => result.current.retry());

    // Then the error clears and the item loads
    await waitFor(() => expect(result.current.items).toEqual(['a']));
    expect(result.current.error).toBeNull();
  });

  it('aborts the running request and drops its result when the loader changes', async () => {
    // Given a first loader whose page never settles until released
    let release: (items: readonly string[]) => void = () => {};
    let firstSignal: AbortSignal | undefined;
    const { result, rerender } = renderList(({ signal }) => {
      firstSignal = signal;
      return new Promise((resolve) => {
        release = resolve;
      });
    });

    // When a new loader replaces it and the old page then resolves
    rerender({ load: makeLoader(['new']) });
    await waitFor(() => expect(result.current.items).toEqual(['new']));
    release(['stale']);

    // Then the first request was aborted and its page is ignored
    expect(firstSignal?.aborted).toBe(true);
    await waitFor(() => expect(result.current.items).toEqual(['new']));
  });

  it('keeps showing a list while the same list is searched again', async () => {
    // Given the results of a search
    const { result, rerender } = renderKeyedList({ load: makeLoader(['a']), listKey: 'songs' });
    await waitFor(() => expect(result.current.items).toEqual(['a']));

    // When its search changes
    rerender({ load: makeLoader(['b']), listKey: 'songs' });
    const itemsWhileLoading = result.current.items;

    // Then the old results give way to the new ones without a gap
    expect(itemsWhileLoading).toEqual(['a']);
    await waitFor(() => expect(result.current.items).toEqual(['b']));
  });

  it('clears the list at once when another list takes its place', async () => {
    // Given one list
    const { result, rerender } = renderKeyedList({ load: makeLoader(['a']), listKey: 'songs' });
    await waitFor(() => expect(result.current.items).toEqual(['a']));

    // When another is opened
    rerender({ load: makeLoader(['b']), listKey: 'other' });

    // Then nothing of the first stays behind
    expect(result.current.items).toEqual([]);
    await waitFor(() => expect(result.current.items).toEqual(['b']));
  });

  it('shows a failed search instead of the results before it', async () => {
    // Given the results of a search
    const { result, rerender } = renderKeyedList({ load: makeLoader(['a']), listKey: 'songs' });
    await waitFor(() => expect(result.current.items).toEqual(['a']));

    // When the next search fails
    rerender({ load: () => Promise.reject(new Error('offline')), listKey: 'songs' });

    // Then the message is not hidden behind old results
    await waitFor(() => expect(result.current.error).toBe(LOAD_ERROR));
    expect(result.current.items).toEqual([]);
  });

  it('describes a failure with a message derived from the error', async () => {
    // Given a loader that fails and an error message built from the failure
    const failingLoader: PageLoader<string> = async () => {
      throw new Error('offline');
    };
    const options = {
      pageSize: PAGE_SIZE,
      errorMessage: (error: unknown) => (error instanceof Error ? error.message : LOAD_ERROR),
    };
    const { result } = renderHook(() => usePagedList(failingLoader, options));

    // When the first page fails
    await waitFor(() => expect(result.current.error).not.toBeNull());

    // Then the derived message is shown
    expect(result.current.error).toBe('offline');
  });

  it('drops matching items and requests the next page from the shifted offset', async () => {
    // Given a first page of two items out of five
    const serverItems = ['a', 'b', 'c', 'd', 'e'];
    const { result } = renderList(makeLoader(serverItems));
    await waitFor(() => expect(result.current.items).toEqual(['a', 'b']));

    // When one shown item is removed on the server and here, and the next page is requested
    serverItems.shift();
    act(() => result.current.removeItems((item) => item === 'a'));
    act(() => result.current.loadMore());

    // Then the removed item is gone and no later item is skipped
    await waitFor(() => expect(result.current.items).toEqual(['b', 'c', 'd']));
  });
});
