import { Observe, ObserveRoot } from 'expo-observe';
import type { ComponentType } from 'react';

// Route parameters that name library content. Screen timings are kept; what was on screen is not.
const PRIVATE_ROUTE_PARAMS = ['id', 'name', 'source', 'kind', 'playlistId', 'playlistName'];

/** Measures screen load and interaction times through EAS Observe. */
export function startUsageMonitoring(): void {
  Observe.configure({
    integrations: { 'expo-router': { filteredParams: PRIVATE_ROUTE_PARAMS } },
  });
}

/** Wraps the root layout so EAS Observe can time the first render. */
export function withUsageMonitoring<Props extends Record<string, unknown>>(
  Component: ComponentType<Props>,
): ComponentType<Props> {
  return ObserveRoot.wrap(Component);
}

/** Grants or withdraws consent; withdrawing also deletes data not yet sent. */
export function setUsageSharing(isShared: boolean): Promise<void> {
  return Observe.setConsent(isShared ? 'granted' : 'not-granted');
}

/** Records an error the app caught itself, which Observe's global handler never sees. */
export function reportUsageError(error: unknown): void {
  Observe.reportError(error);
}
