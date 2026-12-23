import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** `value`, held still while the app is in the background so nothing is drawn that no one sees. */
export function useWhileVisible<T>(value: T): T {
  const [isHidden, setIsHidden] = useState(AppState.currentState === 'background');
  const shownRef = useRef(value);
  if (!isHidden) shownRef.current = value;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setIsHidden(state === 'background'),
    );
    return () => subscription.remove();
  }, []);

  return shownRef.current;
}
