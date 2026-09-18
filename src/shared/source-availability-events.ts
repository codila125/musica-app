type SourceAvailabilityListener = () => void;

const listeners = new Set<SourceAvailabilityListener>();

export function subscribeToSourceAvailability(listener: SourceAvailabilityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySourceAvailabilityChanged(): void {
  for (const listener of listeners) listener();
}
