import type { ReactElement, ReactNode } from 'react';

import { LoadingRows } from '@/shared/components/LoadingRows';
import { MessagePage } from '@/shared/components/MessagePage';

type ListLoadStateProps = {
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly children: ReactNode;
  /** What failed, when it is not the whole library. */
  readonly errorTitle?: string;
  readonly errorMessage?: string;
  /** Sits over the failure page, such as a back arrow. */
  readonly errorHeader?: ReactNode;
};

/**
 * The shape of a list while it loads, a full page with a way to retry when it
 * fails, the list otherwise. The failure fills the page, so leave out the
 * page's own header while there is an error.
 */
export function ListLoadState({
  isLoading,
  error,
  onRetry,
  children,
  errorTitle = 'Can’t load your library',
  errorMessage = 'Check that your server is on and this phone is connected.',
  errorHeader,
}: ListLoadStateProps): ReactElement {
  if (isLoading) return <LoadingRows />;
  if (error === null) return <>{children}</>;
  return (
    <MessagePage
      mood="failure"
      title={errorTitle}
      message={errorMessage}
      action={{ label: 'Try again', onPress: onRetry }}
      header={errorHeader}
    />
  );
}
