import type { ReactElement } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';
import { FONT_FAMILY } from '@/shared/font';
import { useTheme } from '@/shared/hooks/use-theme';
import type { ThemeColor } from '@/shared/theme';

type ThemedTextProps = TextProps & {
  type?: ThemedTextType;
  themeColor?: ThemeColor;
};

type ThemedTextType =
  | 'headline'
  | 'message'
  | 'title'
  | 'songTitle'
  | 'sheetTitle'
  | 'section'
  | 'lead'
  | 'default'
  | 'name'
  | 'small'
  | 'smallBold'
  | 'caption';

export function ThemedText({
  style,
  type = 'default',
  themeColor = 'text',
  ...rest
}: ThemedTextProps): ReactElement {
  const theme = useTheme();
  return (
    <Text style={[styles.font, styles[type], { color: theme[themeColor] }, style]} {...rest} />
  );
}

const styles = StyleSheet.create({
  font: {
    fontFamily: FONT_FAMILY,
  },
  /** The one message of a full page. */
  headline: {
    fontSize: 44,
    lineHeight: 47,
    letterSpacing: -1.76,
    fontWeight: 600,
  },
  /** A message under a header, such as no results. */
  message: {
    fontSize: 35,
    lineHeight: 40,
    letterSpacing: -1.2,
    fontWeight: 600,
  },
  title: {
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.96,
    fontWeight: 600,
  },
  songTitle: {
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.7,
    fontWeight: 600,
  },
  sheetTitle: {
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    fontWeight: 600,
  },
  section: {
    fontSize: 19,
    lineHeight: 26,
    letterSpacing: -0.2,
    fontWeight: 600,
  },
  lead: {
    fontSize: 17,
    lineHeight: 25,
    fontWeight: 500,
  },
  default: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: 500,
  },
  /** Song names, row titles and button labels. */
  name: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 600,
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: 600,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 600,
  },
});
