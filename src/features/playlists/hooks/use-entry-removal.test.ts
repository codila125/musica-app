import { describe, expect, it } from 'bun:test';
import { renderHook } from '@testing-library/react';

import { useEntryRemoval } from './use-entry-removal';

describe('useEntryRemoval', () => {
  it('names the right entry when a second song is removed before the first is gone', async () => {
    // Given a Subsonic playlist, whose entries move up when one is removed
    const sent: string[] = [];
    const remove = async (entryId: string): Promise<boolean> => {
      sent.push(entryId);
      return true;
    };
    const { result } = renderHook(() => useEntryRemoval(true));

    // When the first and second songs are removed quickly one after the other
    await Promise.all([result.current('0', remove), result.current('1', remove)]);

    // Then the server is told to remove the first entry twice
    expect(sent).toEqual(['0', '0']);
  });

  it('keeps ids that belong to their entry', async () => {
    // Given a Jellyfin playlist, whose entries have ids of their own
    const sent: string[] = [];
    const remove = async (entryId: string): Promise<boolean> => {
      sent.push(entryId);
      return true;
    };
    const { result } = renderHook(() => useEntryRemoval(false));

    // When two entries are removed
    await Promise.all([result.current('10', remove), result.current('20', remove)]);

    // Then both are named as they are
    expect(sent).toEqual(['10', '20']);
  });
});
