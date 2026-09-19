import { Host, Slider } from '@expo/ui/jetpack-compose';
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
    <Host matchContents={{ vertical: true }} style={style}>
      <Slider
        value={value}
        min={0}
        max={maximumValue}
        enabled={!disabled}
        colors={{
          activeTrackColor: minimumTrackTintColor,
          inactiveTrackColor: maximumTrackTintColor,
          thumbColor: thumbTintColor,
        }}
        onValueChange={onValueChange}
        onValueChangeFinished={onValueChangeFinished}
      />
    </Host>
  );
}
