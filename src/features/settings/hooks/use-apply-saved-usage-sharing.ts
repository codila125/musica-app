import { useEffect } from 'react';
import { askUsageSharing } from '@/features/settings/ask-usage-sharing';
import {
  applySavedUsageSharing,
  saveUsageSharingChoice,
} from '@/features/settings/usage-sharing-preferences';

/** Applies the saved usage sharing choice once per launch, asking first if there is none. */
export function useApplySavedUsageSharing(): void {
  useEffect(() => {
    applySavedUsageSharing()
      .then((choice) => {
        if (choice === 'undecided') askUsageSharing(saveUsageSharingChoice);
      })
      .catch((error: unknown) =>
        console.warn('Failed to apply the saved usage sharing choice', error),
      );
  }, []);
}
