import { useCallback, useState } from 'react';

import type { CaughtError } from '@/features/crash-report/crash-report.types';
import { buildErrorReport } from '@/features/crash-report/error-report.service';
import { shareErrorReport } from '@/features/crash-report/share-error-report';
import { readAppEnvironment } from '@/lib/app-environment';

export type ShareState =
  | { readonly status: 'idle' }
  | { readonly status: 'sharing' }
  | { readonly status: 'failed' };

type ErrorReportSharing = {
  readonly state: ShareState;
  readonly share: () => void;
};

export function useErrorReportSharing(caught: CaughtError): ErrorReportSharing {
  const [state, setState] = useState<ShareState>({ status: 'idle' });

  const share = useCallback((): void => {
    setState({ status: 'sharing' });
    const report = buildErrorReport({ caught, environment: readAppEnvironment() });
    void shareErrorReport(report).then((outcome) =>
      setState({ status: outcome === 'opened' ? 'idle' : 'failed' }),
    );
  }, [caught]);

  return { state, share };
}
