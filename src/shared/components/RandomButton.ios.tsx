import { Button, Image } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  disabled,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';

import type { RandomButtonProps } from './random-button.types';
import { ThemedHost } from './ThemedHost';

const BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';
// The glass pads its label, so this icon frame lands the circle on the sort menu's size.
const ICON_FRAME_SIZE = 21;

export function RandomButton({ isLoading, onPress, style }: RandomButtonProps): ReactElement {
  return (
    <ThemedHost
      matchContents
      style={[style, { width: ControlButtonSize, height: ControlButtonSize }]}
    >
      <Button
        onPress={onPress}
        testID="random-button"
        modifiers={[
          buttonStyle(BUTTON_STYLE),
          buttonBorderShape('circle'),
          frame({ width: ControlButtonSize, height: ControlButtonSize }),
          disabled(isLoading),
          accessibilityLabel('Play a random song'),
        ]}
      >
        <Image
          systemName="shuffle"
          size={20}
          modifiers={[frame({ width: ICON_FRAME_SIZE, height: ICON_FRAME_SIZE })]}
        />
      </Button>
    </ThemedHost>
  );
}
