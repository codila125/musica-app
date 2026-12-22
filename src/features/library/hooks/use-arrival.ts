import { useEffect } from 'react';
import { Easing, type SharedValue, useSharedValue, withTiming } from 'react-native-reanimated';

/** Long enough for the record and the last row of the first screenful. */
const ARRIVAL_MS = 1400;

/** Milliseconds since the page's songs were ready, for everything that moves in with them. */
export function useArrival(isReady: boolean): SharedValue<number> {
  const elapsed = useSharedValue(0);
  useEffect(() => {
    elapsed.set(
      isReady ? withTiming(ARRIVAL_MS, { duration: ARRIVAL_MS, easing: Easing.linear }) : 0,
    );
  }, [elapsed, isReady]);
  return elapsed;
}
