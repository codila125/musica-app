import Slider from '@expo/ui/community/slider';
import type { JSX } from 'react';

import type { PlayerProgressProps } from './player-progress.types';

export function PlayerProgress({
  value,
  maximumValue,
  disabled,
  minimumTrackTintColor,
  maximumTrackTintColor,
  thumbTintColor,
  onValueChange,
  onValueChangeFinished,
  style,
}: PlayerProgressProps): JSX.Element {
  return (
    <Slider
      value={value}
      minimumValue={0}
      maximumValue={maximumValue}
      disabled={disabled}
      minimumTrackTintColor={minimumTrackTintColor}
      maximumTrackTintColor={maximumTrackTintColor}
      thumbTintColor={thumbTintColor}
      onValueChange={(nextValue) => {
        onValueChange(nextValue);
        onValueChangeFinished();
      }}
      style={style}
    />
  );
}
