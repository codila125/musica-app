import type { ReactElement } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { FONT_FAMILY } from '@/shared/font';
import { useTheme } from '@/shared/hooks/use-theme';

export function ThemedTextInput({ style, ...rest }: TextInputProps): ReactElement {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      style={[styles.font, { color: theme.text }, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  font: {
    fontFamily: FONT_FAMILY,
  },
});
