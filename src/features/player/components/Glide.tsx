import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

/** How long the player takes to make room for lyrics or the queue. */
export const GLIDE_MS = 460;

type GlideProps = {
  /** Distance from the top of the parent. */
  readonly top: number;
  readonly children: ReactNode;
};

/** Holds a full-width part of the player at a height, and slides it when that changes. */
export function Glide({ top, children }: GlideProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.row,
        {
          transform: [{ translateY: top }],
          transitionProperty: 'transform',
          transitionDuration: isMotionReduced ? 0 : GLIDE_MS,
          transitionTimingFunction: 'ease-in-out',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
