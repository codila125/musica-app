import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { CaughtError } from '@/features/crash-report/crash-report.types';
import { useErrorReportSharing } from '@/features/crash-report/hooks/use-error-report-sharing';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

type ErrorScreenProps = {
  readonly caught: CaughtError;
  readonly onPressTryAgain: () => void;
};

export function ErrorScreen({ caught, onPressTryAgain }: ErrorScreenProps): ReactElement {
  const theme = useTheme();
  const { state, share } = useErrorReportSharing(caught);
  const isSharing = state.status === 'sharing';
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle" accessibilityRole="header">
        Something went wrong
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.body}>
        Musica hit an unexpected error. You can try again, or share an error report so it can be
        fixed.
      </ThemedText>
      <Pressable
        onPress={onPressTryAgain}
        accessibilityRole="button"
        accessibilityLabel="Try again"
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">Try again</ThemedText>
      </Pressable>
      <Pressable
        onPress={share}
        disabled={isSharing}
        accessibilityRole="button"
        accessibilityLabel="Share error report"
        accessibilityState={{ disabled: isSharing, busy: isSharing }}
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">Share error report</ThemedText>
      </Pressable>
      {state.status === 'failed' ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityRole="alert">
          Couldn't open an app to share the report.
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  body: {
    textAlign: 'center',
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
});
