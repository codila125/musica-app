import type { ReactElement } from 'react';
import {
  type AccessibilityState,
  type GestureResponderEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import type { GlyphName } from '@/shared/materials/glyph-names';
import type { MaterialName } from '@/shared/materials/materials';
import { PressScale } from '@/shared/motion/PressScale';
import type { ThemeColor } from '@/shared/theme';

import { Glyph } from './Glyph';
import { Surface } from './Surface';

type IconButtonProps = {
  readonly glyph: GlyphName;
  readonly label: string;
  readonly onPress: (event: GestureResponderEvent) => void;
  readonly glyphSize?: number;
  /** Width and height of the tap area; never below 44. */
  readonly size?: number;
  readonly color?: ThemeColor;
  /** Fills the circle behind the icon; without it the icon stands alone. */
  readonly material?: MaterialName;
  readonly isDisabled?: boolean;
  readonly accessibilityState?: AccessibilityState;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
};

export const TAP_SIZE = 44;

export function IconButton({
  glyph,
  label,
  onPress,
  glyphSize = 24,
  size = TAP_SIZE,
  color = 'text',
  material,
  isDisabled = false,
  accessibilityState,
  testID,
  style,
}: IconButtonProps): ReactElement {
  const circle = [styles.circle, { width: size, height: size, borderRadius: size / 2 }];
  const icon = <Glyph name={glyph} size={glyphSize} color={color} />;
  return (
    <PressScale
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, ...accessibilityState }}
      disabled={isDisabled}
      onPress={onPress}
      style={style}
    >
      {material ? (
        <Surface material={material} style={circle}>
          {icon}
        </Surface>
      ) : (
        <View style={circle}>{icon}</View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
