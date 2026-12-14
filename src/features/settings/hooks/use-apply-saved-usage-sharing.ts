import { useEffect } from 'react';
import { applySavedUsageSharing } from '@/features/settings/usage-sharing-preferences';

/** Applies the listener's saved usage sharing choice once per launch. */
export function useApplySavedUsageSharing(): void {
  useEffect(() => {
    void applySavedUsageSharing().catch((error: unknown) =>
      console.warn('Failed to apply the saved usage sharing choice', error),
    );
  }, []);
}
