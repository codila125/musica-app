import { Slider } from '@expo/ui/swift-ui';
import {
  disabled as disabledModifier,
  type ModifierConfig,
  tint as tintModifier,
} from '@expo/ui/swift-ui/modifiers';
import type { JSX } from 'react';
import { ThemedHost } from '@/shared/components/ThemedHost';
import type { PlayerProgressProps } from './player-progress.types';

export function PlayerProgress({
  value,
  maximumValue,
  disabled,
  minimumTrackTintColor,
  onValueChange,
  onValueChangeFinished,
  style,
}: PlayerProgressProps): JSX.Element {
  const modifiers: ModifierConfig[] = [tintModifier(minimumTrackTintColor)];
  if (disabled) modifiers.push(disabledModifier(true));

  return (
    <ThemedHost matchContents={{ vertical: true }} style={style} ignoreSafeArea="all">
      <Slider
        value={value}
        min={0}
        max={maximumValue}
        modifiers={modifiers}
        onValueChange={onValueChange}
        onEditingChanged={(isEditing) => {
          if (!isEditing) onValueChangeFinished();
        }}
      />
    </ThemedHost>
  );
}
