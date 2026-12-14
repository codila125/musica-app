import type { ReactElement } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';
import { FONT_FAMILY } from '@/shared/font';
import { useTheme } from '@/shared/hooks/use-theme';
import type { ThemeColor } from '@/shared/theme';

type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle';
  themeColor?: ThemeColor;
};

export function ThemedText({
  style,
  type = 'default',
  themeColor,
  ...rest
}: ThemedTextProps): ReactElement {
  const theme = useTheme();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        styles.font,
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  font: {
    fontFamily: FONT_FAMILY,
  },
  // Instrument Sans sets narrow, so small copy gets extra leading and tracking.
  small: {
    fontSize: 14,
    lineHeight: 22,
    letterSpacing: 0.2,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 22,
    letterSpacing: 0.2,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
});
