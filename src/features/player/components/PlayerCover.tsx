import { type ReactElement, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { arrive, OVERSHOOT, REDUCED_FADE_MS, travel } from '@/shared/motion/motion';
import type { Track } from '@/shared/types/track';

import { GLIDE_MS } from './Glide';
import type { CoverFrame } from './player-layout';

const PAUSED_SCALE = 0.965;
const PAUSE_MS = 300;
/** The cover swings up a little on its way between the two sizes. */
const ARC_HEIGHT = 26;

type PlayerCoverProps = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly openness: SharedValue<number>;
  /** Where the small player shows the same cover. */
  readonly origin: CoverFrame;
  readonly frame: CoverFrame;
  /** The size the picture is prepared at; other sizes are scaled from it. */
  readonly pictureSize: number;
};

/** The one cover: grows out of the small player, and shrinks to make room for lyrics. */
export function PlayerCover({
  track,
  isPlaying,
  openness,
  origin,
  frame,
  pictureSize,
}: PlayerCoverProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const left = useSharedValue(frame.left);
  const top = useSharedValue(frame.top);
  const size = useSharedValue(frame.size);
  const radius = useSharedValue(frame.radius);
  const scale = useSharedValue(isPlaying ? 1 : PAUSED_SCALE);

  useEffect(() => {
    const timing = travel(isMotionReduced ? 0 : GLIDE_MS);
    left.set(withTiming(frame.left, timing));
    top.set(withTiming(frame.top, timing));
    size.set(withTiming(frame.size, timing));
    radius.set(withTiming(frame.radius, timing));
  }, [frame.left, frame.radius, frame.size, frame.top, isMotionReduced, left, radius, size, top]);

  useEffect(() => {
    if (isMotionReduced) {
      scale.set(withTiming(isPlaying ? 1 : PAUSED_SCALE, { duration: REDUCED_FADE_MS }));
      return;
    }
    scale.set(isPlaying ? withSpring(1, OVERSHOOT) : withTiming(PAUSED_SCALE, arrive(PAUSE_MS)));
  }, [isMotionReduced, isPlaying, scale]);

  const placed = useAnimatedStyle(() => {
    const open = isMotionReduced ? 1 : openness.get();
    const between = (from: number, to: number): number => from + (to - from) * open;
    const shownSize = between(origin.size, size.get());
    const shownScale = shownSize / pictureSize;
    const inset = (shownSize - pictureSize) / 2;
    return {
      borderRadius: between(origin.radius, radius.get()) / shownScale,
      transform: [
        { translateX: between(origin.left, left.get()) + inset },
        {
          translateY:
            between(origin.top, top.get()) + inset - Math.sin(open * Math.PI) * ARC_HEIGHT,
        },
        { scale: shownScale * between(1, scale.get()) },
      ],
    };
  });

  return (
    <Animated.View
      testID="player-cover"
      pointerEvents="none"
      style={[styles.cover, { width: pictureSize, height: pictureSize }, placed]}
    >
      <TrackArtwork track={track} size={pictureSize} radius={0} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
});
