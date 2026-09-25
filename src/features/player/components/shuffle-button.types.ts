export const SHUFFLE_BUTTON_SIZE = 28;

import type { PlaybackMode } from '../player.service';

export type ShuffleButtonProps = {
  readonly playbackMode: PlaybackMode;
  readonly onPress: () => void;
};
