import { Button, Host, Image } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';

import type { ShuffleButtonProps } from './shuffle-button.types';

const ACTIVE_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glassProminent' : 'borderedProminent';
const INACTIVE_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';

export function ShuffleButton({ isShuffled, onPress, style }: ShuffleButtonProps): ReactElement {
  return (
    <Host
      matchContents
      style={[style, { width: ControlButtonSize, height: ControlButtonSize }]}
    >
      <Button
        onPress={onPress}
        testID="shuffle-button"
        modifiers={[
          buttonStyle(isShuffled ? ACTIVE_BUTTON_STYLE : INACTIVE_BUTTON_STYLE),
          buttonBorderShape('circle'),
          frame({ width: ControlButtonSize, height: ControlButtonSize }),
          accessibilityLabel(isShuffled ? 'Shuffle on' : 'Shuffle off'),
          accessibilityValue(isShuffled ? 'On' : 'Off'),
        ]}
      >
        <Image systemName="shuffle" size={20} testID="shuffle-icon" />
      </Button>
    </Host>
  );
}
