import { useEffect } from 'react';

import { type DockedPlayer, dockPlayer } from '@/features/player/player-dock.store';

type PlayerBarControllerProps = DockedPlayer & {
  /** Only the screen in view controls the player. */
  readonly isFocused: boolean;
};

/** Hands a screen's playback controls to the app's one player. Renders nothing itself. */
export function PlayerBarController({ isFocused, ...player }: PlayerBarControllerProps): null {
  useEffect(() => {
    if (isFocused) dockPlayer(player);
  });
  return null;
}
