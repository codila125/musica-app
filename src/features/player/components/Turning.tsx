import type { ReactElement, ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useAmbientLoop } from '@/shared/motion/ambient-motion';

/** About one degree a second. */
const FULL_TURN_MS = 360_000;

type TurningProps = {
  readonly isTurning: boolean;
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

/** Turns a record slowly while music plays, and leaves it where it is when it stops. */
export function Turning({ isTurning, children, style }: TurningProps): ReactElement {
  const turn = useAmbientLoop(isTurning, FULL_TURN_MS);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View pointerEvents="none" style={[style, { transform: [{ rotate }] }]}>
      {children}
    </Animated.View>
  );
}
