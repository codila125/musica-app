import { type ReactElement, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { GlyphName } from '@/shared/materials/glyph-names';
import { arrive } from '@/shared/motion/motion';

import { Glyph } from './Glyph';
import { Surface } from './Surface';

const CROSSING_MS = 1500;
const RECORD_RATIO = 0.98;
/** Where the record stops, leaving a burning crescent at the upper right. */
const REST = { x: -0.05, y: 0.06 } as const;

type EclipseProps = {
  readonly size: number;
  /** The reason, on the record's label. */
  readonly glyph?: GlyphName;
};

/** Something failed: a record crosses the sun until only a crescent burns. */
export function Eclipse({ size, glyph }: EclipseProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const crossing = useSharedValue(isMotionReduced ? 1 : 0);

  useEffect(() => {
    crossing.set(withTiming(1, arrive(CROSSING_MS)));
  }, [crossing]);

  const passing = useAnimatedStyle(() => ({
    opacity: crossing.get(),
    transform: [
      { translateX: (REST.x - (1 - crossing.get()) * 0.9) * size },
      { translateY: (REST.y + (1 - crossing.get()) * 0.5) * size },
    ],
  }));

  const recordSize = size * RECORD_RATIO;
  const labelSize = size * 0.41;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Surface material="sun" style={{ width: size, height: size, borderRadius: size / 2 }} />
      <Animated.View style={[styles.record, passing]}>
        <Surface
          material="disc"
          style={[
            styles.centred,
            { width: recordSize, height: recordSize, borderRadius: recordSize / 2 },
          ]}
        >
          {glyph ? (
            <Surface
              material="cloth"
              style={[
                styles.centred,
                { width: labelSize, height: labelSize, borderRadius: labelSize / 2 },
              ]}
            >
              <Glyph name={glyph} size={size * 0.24} color="danger" />
            </Surface>
          ) : null}
        </Surface>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  record: {
    position: 'absolute',
  },
  centred: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
