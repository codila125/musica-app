import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { ControlButtonSize, Spacing, TabBarHeight } from '@/shared/theme';

type BrowseHeaderProps = {
  readonly title: string;
  readonly top: number;
  readonly onBack: () => void;
};

export const BROWSE_HEADER_HEIGHT: number = ControlButtonSize;

/** A back button and title floating over an album or artist list. */
export function BrowseHeader({ title, top, onBack }: BrowseHeaderProps): ReactElement {
  return (
    <View style={[styles.header, { top }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        style={styles.backButton}
      >
        <ThemedText type="subtitle" style={styles.backArrow}>
          ‹
        </ThemedText>
      </Pressable>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
        {title}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    minHeight: BROWSE_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  backButton: {
    width: TabBarHeight,
    height: TabBarHeight,
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 38,
    lineHeight: 44,
  },
  title: {
    flex: 1,
  },
});
