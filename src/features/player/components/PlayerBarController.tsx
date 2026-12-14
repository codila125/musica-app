import { memo, type NamedExoticComponent } from 'react';

import { ConnectedPlaybackProgress } from './PlaybackProgress';
import type { PlayerBarProps } from './PlayerBar';
import { PlayerBarOverlay } from './PlayerBarOverlay';

type PlayerBarControllerProps = Omit<PlayerBarProps, 'currentTime' | 'duration'>;

export const PlayerBarController: NamedExoticComponent<PlayerBarControllerProps> = memo(
  function PlayerBarController(props: PlayerBarControllerProps) {
    return (
      <PlayerBarOverlay
        {...props}
        progress={<ConnectedPlaybackProgress trackId={props.track.id} onSeek={props.onSeek} />}
      />
    );
  },
);
