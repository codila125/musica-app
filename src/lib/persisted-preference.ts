import { readSecureValue, writeSecureValue } from './secure-store';

export type PersistedPreferenceOptions<T> = {
  readonly key: string;
  readonly fallback: T;
  readonly parse: (stored: string | null) => T;
};

export type PersistedPreference<T> = {
  readonly get: () => T;
  readonly subscribe: (listener: () => void) => () => void;
  readonly load: () => Promise<void>;
  readonly save: (value: T) => Promise<void>;
};

export function createPersistedPreference<T>({
  key,
  fallback,
  parse,
}: PersistedPreferenceOptions<T>): PersistedPreference<T> {
  const listeners = new Set<() => void>();
  let current = fallback;
  // Bumped by every save so a slow initial load can't overwrite a newer choice.
  let revision = 0;

  function publish(value: T): void {
    current = value;
    for (const listener of listeners) listener();
  }

  return {
    get: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: async () => {
      const loadRevision = revision;
      const stored = await readSecureValue(key);
      if (revision === loadRevision) publish(parse(stored));
    },
    save: async (value) => {
      await writeSecureValue(key, String(value));
      revision += 1;
      publish(value);
    },
  };
}
