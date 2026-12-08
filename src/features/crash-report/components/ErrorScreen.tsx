import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

type ErrorScreenProps = {
  readonly onPressTryAgain: () => void;
};

export function ErrorScreen({ onPressTryAgain }: ErrorScreenProps): ReactElement {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">Something went wrong</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.body}>
        Musica hit an unexpected error. You can try again, or share an error report so it can be
        fixed.
      </ThemedText>
      <Pressable
        onPress={onPressTryAgain}
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">Try again</ThemedText>
      </Pressable>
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
