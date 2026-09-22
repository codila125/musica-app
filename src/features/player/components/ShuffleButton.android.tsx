import shuffleIcon from '@expo/material-symbols/shuffle.xml';
import { FilledIconToggleButton, Host, Icon } from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';

import { ControlButtonSize } from '@/shared/theme';

import type { ShuffleButtonProps } from './shuffle-button.types';

export function ShuffleButton({ isShuffled, onPress, style }: ShuffleButtonProps): ReactElement {
  const handleCheckedChange = (checked: boolean): void => {
    if (checked !== isShuffled) {
      onPress();
    }
  };

  return (
    <Host matchContents style={style}>
      <FilledIconToggleButton
        checked={isShuffled}
        onCheckedChange={handleCheckedChange}
        modifiers={[size(ControlButtonSize, ControlButtonSize), testID('shuffle-button')]}
      >
        <Icon source={shuffleIcon} size={20} contentDescription="Shuffle" />
      </FilledIconToggleButton>
    </Host>
  );
}
