import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type DerivedValue, useAnimatedStyle } from 'react-native-reanimated';
import { Picture } from '@/shared/components/Picture';

import { rimAngleFor, rimRadius } from '@/shared/layout/horizon';
import { useMaterials } from '@/shared/materials/use-materials';

/** The picture is 1080 wide, 760 tall, and its rim peaks 26 below the top. */
const PICTURE = { width: 1080, height: 760, rim: 26 } as const;

type TurningRecordProps = {
  readonly width: number;
  /** In degrees; a little to the left at most, which the second copy fills. */
  readonly turn: DerivedValue<number>;
};

/** The nav's own picture of the record, so it lands without a change, turning about its real centre. */
export function TurningRecord({ width, turn }: TurningRecordProps): ReactElement {
  const materials = useMaterials();
  const radius = rimRadius(width);
  const scale = width / PICTURE.width;
  const pictureAngle = 2 * rimAngleFor(width / 2, radius);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, turning]}>
      {[pictureAngle, 0].map((angle) => (
        <View
          key={angle}
          style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angle}rad` }] }]}
        >
          <Picture
            source={materials.arc}
            contentFit="fill"
            style={{
              position: 'absolute',
              left: radius - width / 2,
              top: -PICTURE.rim * scale,
              width,
              height: PICTURE.height * scale,
            }}
          />
        </View>
      ))}
    </Animated.View>
  );
}
