import { StyleSheet, type ViewStyle } from 'react-native';

import { Spacing } from '@/shared/theme';

export const SETTINGS_STYLES: { readonly card: ViewStyle; readonly action: ViewStyle } =
  StyleSheet.create({
    card: {
      alignSelf: 'stretch',
      gap: Spacing.two,
      padding: Spacing.four,
      borderRadius: Spacing.four,
    },
    action: {
      alignSelf: 'flex-start',
      marginTop: Spacing.two,
    },
  });
