import { memo } from 'react';

import { usePlayerProgress } from '../hooks/use-player';
import type { PlayerBarProps } from './PlayerBar';
import { PlayerBarOverlay } from './PlayerBarOverlay';

type PlayerBarControllerProps = Omit<PlayerBarProps, 'currentTime' | 'duration'>;

export const PlayerBarController = memo(function PlayerBarController(
  props: PlayerBarControllerProps,
) {
  const progress = usePlayerProgress();

  return <PlayerBarOverlay {...props} {...progress} />;
});
