import { useEffect, useState } from 'react';

/** Building a page takes a moment, so they are spread out rather than built in one go. */
const TIME_PER_TAB_MS = 1000;

/** How many tabs to have built ahead, so that opening one for the first time takes no longer. */
export function usePreparedTabCount(isLaunchOver: boolean, tabCount: number): number {
  const [count, setCount] = useState(1);

  useEffect(() => {
    if (!isLaunchOver || count >= tabCount) return;
    const next = setTimeout(() => setCount(count + 1), TIME_PER_TAB_MS);
    return () => clearTimeout(next);
  }, [count, isLaunchOver, tabCount]);

  return count;
}
