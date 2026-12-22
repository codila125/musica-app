import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/shared/hooks/use-theme';
import { rimPointAt } from '@/shared/layout/horizon';

import { HalfSun } from './HalfSun';
import type { PlayerLayout } from './player-layout';
import { SeekTime } from './SeekTime';
import { isNearCurve, seekAngleAt, seekShareAt } from './seek-curve';
import { type SeekProps, useSeek } from './use-seek';

/** Half of the smallest comfortable touch height. */
const TOUCH_REACH = 22;
const HELD_GROWTH = 0.2;

type SeekCurveProps = SeekProps & {
  readonly width: number;
  readonly curve: PlayerLayout['seek'];
  readonly times: PlayerLayout['times'];
};

/**
 * The song's length as a curve just outside the record's rim, with the sun as
 * its playhead. Place it so its top edge is on the rim's highest point.
 */
export function SeekCurve({ width, curve, times, trackId, onSeek }: SeekCurveProps): ReactElement {
  const theme = useTheme();
  const centre = width / 2;
  const { share, held, shownSeconds, duration, targetProps } = useSeek({
    trackId,
    onSeek,
    shareAt: (pageX) => seekShareAt(pageX - centre, curve),
    isTouched: ({ nativeEvent: { locationX, locationY } }) =>
      isNearCurve(
        { offset: locationX - centre, drop: locationY - TOUCH_REACH },
        curve,
        TOUCH_REACH + 4,
      ),
  });
  const { halfWidth, radius, sunRadius, lineWidth, lift, drop } = curve;

  // Slides a window over the coloured line, and the line back, so nothing is laid out again.
  const slideOf = (played: number): number => {
    'worklet';
    return rimPointAt(seekAngleAt(played, curve), radius).offset - halfWidth;
  };
  const elapsedWindow = useAnimatedStyle(() => ({
    transform: [{ translateX: slideOf(share.get()) }],
  }));
  const elapsedLine = useAnimatedStyle(() => ({
    transform: [{ translateX: -slideOf(share.get()) }],
  }));
  const sun = useAnimatedStyle(() => {
    const point = rimPointAt(seekAngleAt(share.get(), curve), radius);
    return {
      transform: [
        { translateX: centre + point.offset - sunRadius },
        { translateY: TOUCH_REACH + point.drop - sunRadius },
        { rotate: `${point.angle}rad` },
        { scale: 1 + held.get() * HELD_GROWTH },
      ],
    };
  });

  const lineWindow = {
    left: centre - halfWidth - lineWidth / 2,
    top: TOUCH_REACH - lineWidth,
    width: halfWidth * 2 + lineWidth,
    height: drop + lineWidth * 2,
  };
  const line = (color: string, thickness: number): ReactElement => (
    <ArcLine curve={curve} color={color} thickness={thickness} />
  );
  const timeEdges = { top: times.top, inset: times.inset };
  return (
    <View pointerEvents="box-none" style={styles.origin}>
      <SeekTime
        testID="playback-start-time"
        seconds={shownSeconds}
        align={times.isCentred ? 'center' : 'left'}
        style={{ position: 'absolute', top: timeEdges.top, left: timeEdges.inset }}
      />
      <SeekTime
        seconds={duration}
        align={times.isCentred ? 'center' : 'right'}
        style={{ position: 'absolute', top: timeEdges.top, right: timeEdges.inset }}
      />
      <View
        {...targetProps}
        testID="playback-seek"
        style={[styles.touchArea, { top: -lift - TOUCH_REACH, height: drop + TOUCH_REACH * 2 }]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.window, lineWindow]}>{line(theme.track, lineWidth - 1)}</View>
          <Animated.View style={[styles.window, lineWindow, elapsedWindow]}>
            <Animated.View style={[StyleSheet.absoluteFill, elapsedLine]}>
              {line(theme.liked, lineWidth)}
            </Animated.View>
          </Animated.View>
          <Animated.View style={[styles.sun, { transformOrigin: [sunRadius, sunRadius, 0] }, sun]}>
            <HalfSun radius={sunRadius} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

type ArcLineProps = {
  readonly curve: PlayerLayout['seek'];
  readonly color: string;
  readonly thickness: number;
};

/** The top of a real circle's border, with rounded ends. Fills the window it is put in. */
function ArcLine({ curve, color, thickness }: ArcLineProps): ReactElement {
  const { radius, halfWidth, drop, lineWidth } = curve;
  const outerRadius = radius + thickness / 2;
  const centre = halfWidth + lineWidth / 2;
  const end = {
    position: 'absolute',
    top: lineWidth + drop - thickness / 2,
    width: thickness,
    height: thickness,
    borderRadius: thickness / 2,
    backgroundColor: color,
  } as const;
  return (
    <>
      <View style={[styles.window, { left: lineWidth / 2, width: halfWidth * 2 }, styles.tall]}>
        <View
          style={{
            position: 'absolute',
            left: halfWidth - outerRadius,
            top: lineWidth - thickness / 2,
            width: outerRadius * 2,
            height: outerRadius * 2,
            borderRadius: outerRadius,
            borderWidth: thickness,
            borderColor: color,
          }}
        />
      </View>
      <View style={[end, { left: centre - halfWidth - thickness / 2 }]} />
      <View style={[end, { left: centre + halfWidth - thickness / 2 }]} />
    </>
  );
}

const styles = StyleSheet.create({
  origin: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  touchArea: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  window: {
    position: 'absolute',
    overflow: 'hidden',
  },
  tall: {
    top: 0,
    bottom: 0,
  },
  sun: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
