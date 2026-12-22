import { type ReactElement, useEffect } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Button } from '@/shared/components/Button';
import { Glyph } from '@/shared/components/Glyph';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import type { GlyphName } from '@/shared/materials/glyph-names';
import { arrive } from '@/shared/motion/motion';

const SINK_MS = 900;
const SUN_TRAVEL = 34;

type NoticeCardProps = {
  readonly glyph: GlyphName;
  readonly title: string;
  readonly message?: string;
  readonly action?: { readonly label: string; readonly onPress: () => void };
  readonly style?: StyleProp<ViewStyle>;
};

/** A small problem: the sun sinks behind a record that carries the reason on its label. */
export function NoticeCard({
  glyph,
  title,
  message,
  action,
  style,
}: NoticeCardProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const sunk = useSharedValue(isMotionReduced ? 1 : 0);

  useEffect(() => {
    sunk.set(withTiming(1, arrive(SINK_MS)));
  }, [sunk]);

  const sinking = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - sunk.get()) * SUN_TRAVEL }],
  }));

  return (
    <Surface
      material="surface"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.card, style]}
    >
      <Animated.View style={[styles.sun, sinking]}>
        <Surface material="sunSmall" style={styles.sunFill} />
      </Animated.View>
      <Surface material="disc" style={styles.record} />
      <Surface material="cloth" style={styles.label}>
        <Glyph name={glyph} size={25} color="danger" />
      </Surface>
      <View style={styles.words}>
        <ThemedText type="name">{title}</ThemedText>
        {message ? (
          <ThemedText type="small" themeColor="textSecondary">
            {message}
          </ThemedText>
        ) : null}
      </View>
      {action ? <Button label={action.label} variant="primary" onPress={action.onPress} /> : null}
    </Surface>
  );
}

const RECORD_SIZE = 164;
const SUN_SIZE = 36;
const LABEL_SIZE = 46;

const styles = StyleSheet.create({
  card: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 112,
    borderRadius: 24,
  },
  sun: {
    position: 'absolute',
    left: 64,
    top: '50%',
    marginTop: -SUN_SIZE / 2 + 12,
  },
  sunFill: {
    width: SUN_SIZE,
    height: SUN_SIZE,
    borderRadius: SUN_SIZE / 2,
  },
  record: {
    position: 'absolute',
    left: -84,
    top: '50%',
    width: RECORD_SIZE,
    height: RECORD_SIZE,
    marginTop: -RECORD_SIZE / 2 + 12,
    borderRadius: RECORD_SIZE / 2,
  },
  label: {
    position: 'absolute',
    left: 14,
    top: '50%',
    width: LABEL_SIZE,
    height: LABEL_SIZE,
    marginTop: -LABEL_SIZE / 2 + 12,
    borderRadius: LABEL_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    flex: 1,
    gap: 2,
  },
});
