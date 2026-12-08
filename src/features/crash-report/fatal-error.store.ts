import type { CaughtError } from './crash-report.types';

export type FatalErrorState =
  | { readonly status: 'none' }
  | { readonly status: 'fatal'; readonly caught: CaughtError };

const NO_FATAL_ERROR: FatalErrorState = { status: 'none' };

// In memory only: a fatal error screen should not outlive the app session that raised it.
const listeners = new Set<() => void>();
let current: FatalErrorState = NO_FATAL_ERROR;

function update(state: FatalErrorState): void {
  current = state;
  for (const listener of listeners) listener();
}

export function getFatalError(): FatalErrorState {
  return current;
}

export function showFatalError(error: unknown): void {
  update({ status: 'fatal', caught: { error, occurredAt: new Date() } });
}

export function clearFatalError(): void {
  update(NO_FATAL_ERROR);
}

export function subscribeToFatalError(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
