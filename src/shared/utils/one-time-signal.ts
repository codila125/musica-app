export type OneTimeSignal = {
  /** Later calls change nothing. */
  readonly send: () => void;
  /** Calls `listener` once it is sent, or at once if it already was. Returns a way to stop waiting. */
  readonly listen: (listener: () => void) => () => void;
};

export function createOneTimeSignal(): OneTimeSignal {
  let isSent = false;
  const listeners = new Set<() => void>();
  return {
    send: () => {
      if (isSent) return;
      isSent = true;
      for (const listener of listeners) listener();
      listeners.clear();
    },
    listen: (listener) => {
      if (isSent) {
        listener();
        return () => {};
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
