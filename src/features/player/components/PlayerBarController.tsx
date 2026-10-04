import { memo } from 'react';

import { ConnectedPlaybackProgress } from './PlaybackProgress';
import type { PlayerBarProps } from './PlayerBar';
import { PlayerBarOverlay } from './PlayerBarOverlay';

type PlayerBarControllerProps = Omit<PlayerBarProps, 'currentTime' | 'duration'>;

export const PlayerBarController = memo(function PlayerBarController(
  props: PlayerBarControllerProps,
) {
  return (
    <PlayerBarOverlay
      {...props}
      progress={<ConnectedPlaybackProgress trackId={props.track.id} onSeek={props.onSeek} />}
    />
  );
});
