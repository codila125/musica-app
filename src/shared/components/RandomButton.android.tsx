import shuffleIcon from '@expo/material-symbols/shuffle.xml';
import { FilledIconButton, Icon } from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';

import { useTheme } from '@/shared/hooks/use-theme';
import { ControlButtonSize } from '@/shared/theme';

import type { RandomButtonProps } from './random-button.types';
import { ThemedHost } from './ThemedHost';

export function RandomButton({ isLoading, onPress, style }: RandomButtonProps): ReactElement {
  const theme = useTheme();

  return (
    <ThemedHost matchContents style={style}>
      <FilledIconButton
        onClick={onPress}
        enabled={!isLoading}
        colors={{
          containerColor: theme.backgroundSelected,
          contentColor: theme.text,
        }}
        modifiers={[size(ControlButtonSize, ControlButtonSize), testID('random-button')]}
      >
        <Icon source={shuffleIcon} size={20} contentDescription="Play a random song" />
      </FilledIconButton>
    </ThemedHost>
  );
}
