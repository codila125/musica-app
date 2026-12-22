import type { ReactElement } from 'react';

import type { PlaybackMode } from '@/features/player/player.service';
import { IconButton } from '@/shared/components/IconButton';
import type { ThemeColor } from '@/shared/theme';

const MODE_LABEL: Readonly<Record<PlaybackMode, string>> = {
  normal: 'Shuffle off',
  shuffle: 'Shuffle on',
  repeat: 'Repeat current track',
};

type PlaybackModeButtonProps = {
  readonly playbackMode: PlaybackMode;
  readonly onPress: () => void;
  readonly color: ThemeColor;
  readonly glyphSize: number;
};

/** Cycles through normal, shuffle and repeat-one; filled with the sun while either is on. */
export function PlaybackModeButton({
  playbackMode,
  onPress,
  color,
  glyphSize,
}: PlaybackModeButtonProps): ReactElement {
  const isOn = playbackMode !== 'normal';
  return (
    <IconButton
      testID="shuffle-button"
      glyph={playbackMode === 'repeat' ? 'repeat-one' : 'shuffle'}
      label={MODE_LABEL[playbackMode]}
      glyphSize={glyphSize}
      color={isOn ? 'onSun' : color}
      material={isOn ? 'play' : undefined}
      accessibilityState={{ checked: isOn }}
      onPress={onPress}
    />
  );
}
