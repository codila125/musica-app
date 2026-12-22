import type { ReactElement, ReactNode } from 'react';

import type { BrowsePlayer } from '@/features/library/hooks/use-browse-player';
import { MessagePage } from '@/shared/components/MessagePage';
import { Page } from '@/shared/components/Page';
import { BackHeader } from '@/shared/components/PageHeader';

import { LibraryPlayerBar } from './LibraryPlayerBar';

type BrowseScreenFrameProps = {
  readonly kind: 'album' | 'artist';
  readonly name: string;
  /** False when the route named nothing to open. */
  readonly isAvailable: boolean;
  readonly hasFailed: boolean;
  readonly player: BrowsePlayer;
  readonly isFocused: boolean;
  readonly onRetry: () => void;
  readonly onBack: () => void;
  readonly children: ReactNode;
};

/** An album or artist page under its back arrow, or a full page saying why it can't be shown. */
export function BrowseScreenFrame({
  kind,
  name,
  isAvailable,
  hasFailed,
  player,
  isFocused,
  onRetry,
  onBack,
  children,
}: BrowseScreenFrameProps): ReactElement {
  const header = <BackHeader onBack={onBack} />;
  if (!isAvailable) {
    return (
      <MessagePage
        mood="failure"
        title={`Can’t open this ${kind}`}
        message="Go back and choose it again."
        action={{ label: 'Go back', onPress: onBack }}
        header={header}
      />
    );
  }
  return (
    <>
      {hasFailed ? (
        <MessagePage
          mood="failure"
          title={`Can’t load this ${kind}`}
          message="Check that your server is on and this phone is connected."
          action={{ label: 'Try again', onPress: onRetry }}
          header={header}
        />
      ) : (
        <Page>
          {header}
          {children}
        </Page>
      )}
      <LibraryPlayerBar
        controls={player.controls}
        trackActions={player.trackActions}
        isFocused={isFocused}
        sourceLabel={name}
      />
    </>
  );
}
