import type { ReactElement } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/shared/hooks/use-theme';
import type { GlyphName } from '@/shared/materials/glyph-names';
import type { MaterialName } from '@/shared/materials/materials';
import { PressScale } from '@/shared/motion/PressScale';
import type { ThemeColor } from '@/shared/theme';

import { Glyph } from './Glyph';
import { Spinner } from './Spinner';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';

/** `plain` is words alone, for the way out below a main button. */
type ButtonVariant = 'primary' | 'quiet' | 'plain' | 'danger' | 'dangerQuiet';
type ButtonSize = 'small' | 'medium' | 'regular' | 'large';

type ButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly glyph?: GlyphName;
  readonly isBusy?: boolean;
  readonly isDisabled?: boolean;
  /** Said by screen readers instead of the label when the label alone is unclear. */
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
};

const LOOKS: Readonly<
  Record<ButtonVariant, { readonly material?: MaterialName; readonly color: ThemeColor }>
> = {
  primary: { material: 'primary', color: 'onAccent' },
  quiet: { material: 'raised', color: 'text' },
  plain: { color: 'text' },
  danger: { material: 'danger', color: 'background' },
  dangerQuiet: { material: 'surface', color: 'danger' },
};

const GLYPH_SIZES: Readonly<Record<ButtonSize, number>> = {
  small: 18,
  medium: 20,
  regular: 20,
  large: 21,
};

export function Button({
  label,
  onPress,
  variant = 'quiet',
  size = 'regular',
  glyph,
  isBusy = false,
  isDisabled = false,
  accessibilityLabel = label,
  testID,
  style,
}: ButtonProps): ReactElement {
  const theme = useTheme();
  const { material, color } = LOOKS[variant];
  const isInactive = isDisabled || isBusy;
  const outline =
    variant === 'dangerQuiet' ? [styles.outline, { borderColor: `${theme.danger}66` }] : null;
  const pill = [styles.pill, styles[size], outline];
  const content = (
    <>
      {isBusy ? <Spinner size={GLYPH_SIZES[size]} color={color} /> : null}
      {glyph && !isBusy ? <Glyph name={glyph} size={GLYPH_SIZES[size]} color={color} /> : null}
      <ThemedText
        type={size === 'small' ? 'smallBold' : 'name'}
        themeColor={color}
        numberOfLines={1}
      >
        {label}
      </ThemedText>
    </>
  );
  return (
    <PressScale
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isInactive, busy: isBusy }}
      disabled={isInactive}
      hitSlop={size === 'large' ? 0 : HIT_SLOP}
      onPress={onPress}
      style={style}
    >
      {material ? (
        <Surface material={material} style={pill}>
          {content}
        </Surface>
      ) : (
        <View style={pill}>{content}</View>
      )}
    </PressScale>
  );
}

const HIT_SLOP = 6;

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outline: {
    borderWidth: 1.5,
  },
  small: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  medium: {
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 18,
  },
  regular: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
  },
  large: {
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 18,
  },
});
