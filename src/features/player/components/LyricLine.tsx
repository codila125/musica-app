import { memo, type NamedExoticComponent, type ReactElement } from 'react';
import { type LayoutChangeEvent, StyleSheet, type TextStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { ThemedText } from '@/shared/components/ThemedText';
import { REDUCED_FADE_MS } from '@/shared/motion/motion';

import type { PlayerLayout } from './player-layout';

export const LINE_MOVE_MS = 620;
const ACTIVE_SCALE = 1.035;

type Moment = 'past' | 'now' | 'coming';

const OPACITY: Readonly<Record<Moment, number>> = { past: 0.55, now: 1, coming: 0.85 };

export function lyricTextStyle({ fontSize }: PlayerLayout['lyrics']): TextStyle {
  return {
    fontSize,
    lineHeight: Math.round(fontSize * 1.25),
    letterSpacing: fontSize * -0.02,
    fontWeight: 600,
  };
}

type LyricLineProps = {
  readonly text: string;
  readonly look: PlayerLayout['lyrics'];
  readonly moment: Moment;
  readonly onLayout: (event: LayoutChangeEvent) => void;
};

export const LyricLine: NamedExoticComponent<LyricLineProps> = memo(
  function LyricLine({ text, look, moment, onLayout }: LyricLineProps): ReactElement {
    const isMotionReduced = useReducedMotion();
    const isNow = moment === 'now';
    return (
      <Animated.View
        onLayout={onLayout}
        style={[
          styles.line,
          {
            marginBottom: look.gap,
            opacity: OPACITY[moment],
            transform: [{ scale: isNow && !isMotionReduced ? ACTIVE_SCALE : 1 }],
            transitionProperty: ['opacity', 'transform'],
            transitionDuration: isMotionReduced ? REDUCED_FADE_MS : LINE_MOVE_MS,
            transitionTimingFunction: 'ease-out',
          },
        ]}
      >
        <ThemedText
          themeColor={isNow ? 'text' : 'textSecondary'}
          aria-selected={isNow}
          style={lyricTextStyle(look)}
        >
          {text}
        </ThemedText>
      </Animated.View>
    );
  },
  // Its place is reported once; a new handler alone changes nothing on screen.
  (previous, next) =>
    previous.text === next.text && previous.look === next.look && previous.moment === next.moment,
);

const styles = StyleSheet.create({
  line: {
    // Leaves room for the growing line, so it never reaches past the margin.
    paddingRight: 12,
    transformOrigin: 'left center',
  },
});
