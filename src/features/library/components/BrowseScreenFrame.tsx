import { LinearGradient } from 'expo-linear-gradient';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

import { BROWSE_HEADER_HEIGHT, BrowseHeader } from './BrowseHeader';

type BrowseScreenFrameProps = {
  readonly title: string;
  /** Shown instead of the content when the route named nothing to open. */
  readonly unavailableMessage: string | null;
  readonly onBack: () => void;
  readonly children: (contentPaddingTop: number) => ReactNode;
};

/** The shell of an album or artist screen: a list scrolling under a floating back header. */
export function BrowseScreenFrame({
  title,
  unavailableMessage,
  onBack,
  children,
}: BrowseScreenFrameProps): ReactElement {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const headerTop = insets.top + Spacing.two;
  const contentPaddingTop = headerTop + BROWSE_HEADER_HEIGHT + Spacing.four;

  return (
    <ThemedView style={styles.container}>
      {unavailableMessage === null ? (
        children(contentPaddingTop)
      ) : (
        <View style={styles.unavailable}>
          <ThemedText type="small" themeColor="textSecondary">
            {unavailableMessage}
          </ThemedText>
        </View>
      )}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, `${theme.background}00`]}
        style={[styles.fade, { height: contentPaddingTop }]}
      />
      <BrowseHeader title={title} top={headerTop} onBack={onBack} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  unavailable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  fade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
