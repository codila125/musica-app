import { useEffect, useState } from 'react';

type Latest<Value> = { readonly current: Value };

/** The newest value of something, for gestures and frames that outlive a render. */
export function useLatest<Value>(value: Value): Latest<Value> {
  const [latest] = useState<{ current: Value }>(() => ({ current: value }));
  useEffect(() => {
    latest.current = value;
  }, [latest, value]);
  return latest;
}
