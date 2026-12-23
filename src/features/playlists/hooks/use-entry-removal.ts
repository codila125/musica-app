import { useCallback, useRef } from 'react';

import { entryAfterRemovals } from '@/features/playlists/playlist-entries.service';

type RemoveEntry = (entryId: string) => Promise<boolean>;

/**
 * Removes the entries of one playlist one after another. Where entries are known by their place, an
 * entry chosen before an earlier removal finished is looked up again.
 */
export function useEntryRemoval(
  hasMovingEntries: boolean,
): (entryId: string, remove: RemoveEntry) => Promise<boolean> {
  const removedRef = useRef<readonly string[]>([]);
  const lastRef = useRef<Promise<unknown>>(Promise.resolve());

  return useCallback(
    (entryId: string, remove: RemoveEntry): Promise<boolean> => {
      const known = removedRef.current.length;
      const removal = lastRef.current.then(async (): Promise<boolean> => {
        const place = hasMovingEntries
          ? entryAfterRemovals(entryId, removedRef.current.slice(known))
          : entryId;
        if (place === null) return true;
        const isRemoved = await remove(place);
        if (isRemoved) removedRef.current = [...removedRef.current, place];
        return isRemoved;
      });
      // A removal that failed must not hold up the next one.
      lastRef.current = removal.catch(() => false);
      return removal;
    },
    [hasMovingEntries],
  );
}
