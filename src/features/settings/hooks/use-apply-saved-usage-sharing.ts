import { useCallback, useEffect, useState } from 'react';

import {
  applySavedUsageSharing,
  saveUsageSharingChoice,
  type UsageSharingChoice,
} from '@/features/settings/usage-sharing-preferences';

type UsageSharingQuestion = {
  /** True on a launch where the listener has never answered. */
  readonly isAsking: boolean;
  readonly answer: (choice: Exclude<UsageSharingChoice, 'undecided'>) => void;
};

/** Applies the saved usage sharing choice once per launch, asking first if there is none. */
export function useApplySavedUsageSharing(): UsageSharingQuestion {
  const [isAsking, setIsAsking] = useState(false);

  useEffect(() => {
    applySavedUsageSharing()
      .then((choice) => setIsAsking(choice === 'undecided'))
      .catch((error: unknown) =>
        console.warn('Failed to apply the saved usage sharing choice', error),
      );
  }, []);

  const answer = useCallback<UsageSharingQuestion['answer']>((choice) => {
    setIsAsking(false);
    saveUsageSharingChoice(choice).catch((error: unknown) =>
      console.warn('Failed to save the usage sharing choice', error),
    );
  }, []);

  return { isAsking, answer };
}
