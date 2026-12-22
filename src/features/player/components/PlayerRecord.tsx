import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';
import { Picture } from '@/shared/components/Picture';

import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { useMaterials } from '@/shared/materials/use-materials';

import { Glide } from './Glide';
import { Turning } from './Turning';

type PlayerRecordProps = {
  readonly width: number;
  /** The same wherever the rim is, so its fade does not jump. */
  readonly height: number;
  /** Where the rim peaks once the player is open. */
  readonly top: number;
  /** Where it starts: on the nav's own rim, or below the screen. */
  readonly restingTop: number;
  readonly isPlaying: boolean;
  readonly openness: SharedValue<number>;
};

/** The record under the controls. It rises out of the nav, and turns while music plays. */
export function PlayerRecord({
  width,
  height,
  top,
  restingTop,
  isPlaying,
  openness,
}: PlayerRecordProps): ReactElement {
  const materials = useMaterials();
  const isMotionReduced = useReducedMotion();
  const rising = useAnimatedStyle(() => ({
    // Fades in over the nav's record, which is in the same place, so its tabs do not vanish at once.
    opacity: Math.min(1, openness.get() * 3),
    transform: [{ translateY: isMotionReduced ? 0 : (1 - openness.get()) * (restingTop - top) }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, rising]}>
      <Glide top={top}>
        <RecordHorizon width={width} top={0} height={height} isFaded>
          <Turning isTurning={isPlaying} style={StyleSheet.absoluteFill}>
            <Picture source={materials.record} contentFit="fill" style={StyleSheet.absoluteFill} />
          </Turning>
        </RecordHorizon>
      </Glide>
    </Animated.View>
  );
}
