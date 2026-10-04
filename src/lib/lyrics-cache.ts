import { subscribeToSourceAvailability } from '@/shared/source-availability-events';

type Entry = { readonly value: string | null; readonly expiresAt: number };
type Lookup = {
  readonly controller: AbortController;
  readonly promise: Promise<string | null>;
  consumers: number;
};
const cache = new Map<string, Entry>();
const pending = new Map<string, Lookup>();
const MAX_ENTRIES = 128;

subscribeToSourceAvailability(() => {
  cache.clear();
  for (const lookup of pending.values()) lookup.controller.abort();
  pending.clear();
});

export function readCachedLyrics(
  key: string,
  load: (signal: AbortSignal) => Promise<string | null>,
  signal?: AbortSignal,
): Promise<string | null> {
  if (signal?.aborted) return Promise.resolve(null);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  cache.delete(key);
  let lookup = pending.get(key);
  if (!lookup) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const promise = load(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          if (cache.size >= MAX_ENTRIES) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
          }
          cache.set(key, {
            value,
            expiresAt: Date.now() + (value === null ? 300_000 : 86_400_000),
          });
        }
        return value;
      })
      .finally(() => {
        clearTimeout(timeout);
        if (pending.get(key)?.controller === controller) pending.delete(key);
      });
    lookup = { controller, promise, consumers: 0 };
    pending.set(key, lookup);
  }
  const shared = lookup;
  shared.consumers += 1;
  return new Promise((resolve, reject) => {
    let isFinished = false;
    const finish = (): boolean => {
      if (isFinished) return false;
      isFinished = true;
      signal?.removeEventListener('abort', cancel);
      shared.controller.signal.removeEventListener('abort', timedOut);
      shared.consumers -= 1;
      return true;
    };
    const cancel = (): void => {
      if (!finish()) return;
      resolve(null);
      if (shared.consumers === 0) {
        shared.controller.abort();
        if (pending.get(key) === shared) pending.delete(key);
      }
    };
    const timedOut = (): void => {
      if (finish()) resolve(null);
    };
    signal?.addEventListener('abort', cancel, { once: true });
    shared.controller.signal.addEventListener('abort', timedOut, { once: true });
    shared.promise.then(
      (value) => {
        if (finish()) resolve(value);
      },
      (error: unknown) => {
        if (finish()) reject(error);
      },
    );
  });
}
