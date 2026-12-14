import { Observe, ObserveRoot } from 'expo-observe';
import type { ComponentType } from 'react';

import { redactSensitiveText } from '@/shared/utils/redact-sensitive-text';

// Route parameters that name library content. Screen timings are kept; what was on screen is not.
const PRIVATE_ROUTE_PARAMS = ['id', 'name', 'source', 'kind', 'playlistId', 'playlistName'];

/** Measures screen load and interaction times through EAS Observe. */
export function startUsageMonitoring(): void {
  Observe.configure({
    // Observe's own handler would send raw messages; errors go through reportUsageError redacted.
    errorHandlingEnabled: false,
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

function redactError(error: unknown): Error {
  if (!(error instanceof Error)) return new Error(redactSensitiveText(String(error)));
  const redacted = new Error(redactSensitiveText(error.message));
  redacted.name = error.name;
  redacted.stack = redactSensitiveText(error.stack ?? '');
  return redacted;
}

/** Records an error with server addresses and logins removed from its message and stack. */
export function reportUsageError(error: unknown): void {
  Observe.reportError(redactError(error));
}
