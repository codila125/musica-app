import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

type ListLoadStateProps = {
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly contentPaddingTop: number;
  readonly onRetry: () => void;
  readonly children: ReactNode;
};

/** A spinner while loading, the error with a retry button on failure, the list otherwise. */
export function ListLoadState({
  isLoading,
  error,
  contentPaddingTop,
  onRetry,
  children,
}: ListLoadStateProps): ReactElement {
  const theme = useTheme();
  if (isLoading) return <ActivityIndicator style={{ marginTop: contentPaddingTop }} />;
  if (error === null) return <>{children}</>;
  return (
    <ThemedView style={[styles.errorState, { paddingTop: contentPaddingTop }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {error}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={[styles.retryButton, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">Try again</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  retryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
});
