import type { ReactElement } from 'react';

import type { PlaybackFailure } from '@/lib/playback-failure';
import { NoticeCard } from '@/shared/overlays/NoticeCard';

import { FAILURE_WORDS } from './playback-failure-words';

type PlaybackFailureNoticeProps = {
  readonly failure: PlaybackFailure;
  /** Uses a shorter button, so the card stays two lines tall on small phones. */
  readonly isTight: boolean;
  readonly onRetry: () => void;
};

export function PlaybackFailureNotice({
  failure,
  isTight,
  onRetry,
}: PlaybackFailureNoticeProps): ReactElement {
  return (
    <NoticeCard
      {...FAILURE_WORDS[failure]}
      action={{ label: isTight ? 'Retry' : 'Try again', onPress: onRetry }}
    />
  );
}
