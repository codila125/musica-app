import type { ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { useDock } from '@/shared/layout/dock';

const BAR_HEIGHT = 48;
/** The large title is gone between these two scroll positions. */
const APPEARS_BETWEEN = [36, 58];

type ScrolledTitleProps = {
  readonly title: string;
  readonly scrollOffset: SharedValue<number>;
};

/** A small title that takes over at the top once the large one has scrolled away. */
export function ScrolledTitle({ title, scrollOffset }: ScrolledTitleProps): ReactElement {
  const insets = useSafeAreaInsets();
  const dock = useDock();
  const window = useWindowDimensions();
  const appearing = useAnimatedStyle(() => ({
    opacity: interpolate(scrollOffset.get(), APPEARS_BETWEEN, [0, 1], 'clamp'),
  }));
  return (
    <Animated.View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.bar, { height: insets.top + BAR_HEIGHT, paddingTop: insets.top }, appearing]}
    >
      {/* As large as the page and in the same place, so its texture runs on unbroken. */}
      <View style={[styles.page, { left: -dock.left, width: window.width, height: window.height }]}>
        <Surface material="cloth" style={styles.fill} />
      </View>
      <ThemedText type="name" style={styles.title}>
        {title}
      </ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  page: {
    position: 'absolute',
    top: 0,
  },
  fill: {
    flex: 1,
  },
  title: {
    fontSize: 17,
  },
});
