import { useCallback, useEffect, useRef, useState } from 'react';

type TabRequest = {
  /** The tab to show as current: the one just pressed, even while its page is still being built. */
  readonly shownIndex: number;
  readonly request: (index: number, open: () => void) => void;
};

/**
 * Lets the nav answer a press at once. Building a page can take a few hundred milliseconds, and
 * the nav would otherwise stand still for as long.
 */
export function useTabRequest(currentIndex: number): TabRequest {
  const [requestedIndex, setRequestedIndex] = useState<number | null>(null);
  const frameRef = useRef(0);

  useEffect(() => {
    setRequestedIndex((requested) => (requested === currentIndex ? null : requested));
  }, [currentIndex]);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const request = useCallback(
    (index: number, open: () => void): void => {
      cancelAnimationFrame(frameRef.current);
      setRequestedIndex(index === currentIndex ? null : index);
      frameRef.current = requestAnimationFrame(open);
    },
    [currentIndex],
  );

  return { shownIndex: requestedIndex ?? currentIndex, request };
}
