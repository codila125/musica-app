import { type ReactElement, useEffect, useRef } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Glyph } from '@/shared/components/Glyph';
import { arrive } from '@/shared/motion/motion';

import type { NavIconPart, NavTab } from './nav-tabs';

const ARRIVAL_MS = 640;
const STAGGER_MS = 70;
const FADE_MS = 200;
const ICON_SIZE = 27;
/** Where the grooves of the Playlists icon begin, so they draw from there. */
const GROOVE_START = '14%';

type NavIconProps = {
  readonly tab: NavTab;
  readonly isCurrent: boolean;
};

/** A tab's icon. Its solid part fills in and moves when the tab becomes current. */
export function NavIcon({ tab, isCurrent }: NavIconProps): ReactElement {
  const color = isCurrent ? 'onRecordSelected' : 'onRecord';
  return (
    <View style={styles.icon}>
      {tab.base ? <Glyph name={tab.base} size={ICON_SIZE} color={color} /> : null}
      {tab.parts.map((part) => (
        <MovingPart key={part.glyph} part={part} isCurrent={isCurrent} />
      ))}
    </View>
  );
}

type MovingPartProps = {
  readonly part: NavIconPart;
  readonly isCurrent: boolean;
};

function MovingPart({ part, isCurrent }: MovingPartProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const arrival = useSharedValue(1);
  const fill = useSharedValue(isCurrent ? 1 : 0);
  const wasCurrentRef = useRef(isCurrent);

  useEffect(() => {
    fill.set(withTiming(isCurrent ? 1 : 0, { duration: FADE_MS }));
    const hasArrived = isCurrent && !wasCurrentRef.current;
    wasCurrentRef.current = isCurrent;
    if (!hasArrived || isMotionReduced) return;
    arrival.set(0);
    arrival.set(withDelay(part.order * STAGGER_MS, withTiming(1, arrive(ARRIVAL_MS))));
  }, [arrival, fill, isCurrent, isMotionReduced, part.order]);

  const moving = useAnimatedStyle(() => partMotion(part.motion, arrival));
  const filled = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const outlined = useAnimatedStyle(() => ({ opacity: part.currentGlyph ? 1 - fill.get() : 1 }));
  const color = isCurrent ? 'onRecordSelected' : 'onRecord';

  return (
    <Animated.View style={[styles.part, part.motion === 'draw' && styles.groove, moving]}>
      <Animated.View style={[styles.part, outlined]}>
        <Glyph name={part.glyph} size={ICON_SIZE} color={color} />
      </Animated.View>
      {part.currentGlyph ? (
        <Animated.View style={[styles.part, filled]}>
          <Glyph name={part.currentGlyph} size={ICON_SIZE} color="onRecordSelected" />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

function partMotion(motion: NavIconPart['motion'], arrival: SharedValue<number>): ViewStyle {
  'worklet';
  const left = 1 - arrival.get();
  switch (motion) {
    case 'rise':
      return { transform: [{ translateY: left * 5 }] };
    case 'land':
      return {
        transform: [
          { translateY: left * -7 },
          { rotate: `${Math.sin(arrival.get() * Math.PI * 3) * 16 * left}deg` },
        ],
      };
    case 'draw':
      return { transform: [{ scaleX: 1 - left * 0.8 }] };
    case 'drop':
      return { transform: [{ translateY: left * -6 }] };
    case 'turn':
      return { transform: [{ rotate: `${left * -90}deg` }] };
  }
}

const styles = StyleSheet.create({
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  part: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  groove: {
    transformOrigin: [GROOVE_START, '50%', 0],
  },
});
