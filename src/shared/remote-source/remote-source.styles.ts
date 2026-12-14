import { StyleSheet, type ViewStyle } from 'react-native';

import { Spacing } from '@/shared/theme';

export const REMOTE_SOURCE_STYLES: { readonly button: ViewStyle } = StyleSheet.create({
  button: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
});
