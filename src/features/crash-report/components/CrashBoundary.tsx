import { type ReactElement, type ReactNode, useEffect, useSyncExternalStore } from 'react';

import { ErrorScreen } from '@/features/crash-report/components/ErrorScreen';
import { RenderErrorBoundary } from '@/features/crash-report/components/RenderErrorBoundary';
import {
  clearFatalError,
  getFatalError,
  showFatalError,
  subscribeToFatalError,
} from '@/features/crash-report/fatal-error.store';
import { interceptFatalErrors } from '@/lib/fatal-errors';
import { reportUsageError } from '@/lib/usage-monitoring';

// The app keeps running after a release fatal error, so usage monitoring never sees it on its own.
function handleFatalError(error: unknown): void {
  reportUsageError(error);
  showFatalError(error);
}

type CrashBoundaryProps = {
  readonly children: ReactNode;
};

export function CrashBoundary({ children }: CrashBoundaryProps): ReactElement {
  const fatalError = useSyncExternalStore(subscribeToFatalError, getFatalError);

  useEffect(() => interceptFatalErrors(handleFatalError), []);

  if (fatalError.status === 'fatal') {
    return <ErrorScreen caught={fatalError.caught} onPressTryAgain={clearFatalError} />;
  }
  return <RenderErrorBoundary>{children}</RenderErrorBoundary>;
}
