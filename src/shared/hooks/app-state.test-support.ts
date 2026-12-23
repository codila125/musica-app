import { spyOn } from 'bun:test';
import { AppState, type AppStateStatus } from 'react-native';

type FakeAppState = {
  readonly changeState: (state: AppStateStatus) => void;
  readonly restore: () => void;
};

/** Lets a test send the app to the background and back. */
export function spyOnAppState(): FakeAppState {
  const listeners = new Set<(state: AppStateStatus) => void>();
  const spy = spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    // RN 0.88 types the listener per event name; this spy only serves 'change'.
    const onChange = listener as (state: AppStateStatus) => void;
    listeners.add(onChange);
    return { remove: () => listeners.delete(onChange) } as unknown as ReturnType<
      typeof AppState.addEventListener
    >;
  });
  return {
    changeState: (state) => {
      for (const listener of listeners) listener(state);
    },
    restore: () => spy.mockRestore(),
  };
}
