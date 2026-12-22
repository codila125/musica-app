import { LinearGradient } from 'expo-linear-gradient';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Picture } from '@/shared/components/Picture';

import { usePalette } from '@/shared/hooks/use-theme';
import { rimRadius } from '@/shared/layout/horizon';
import { MATERIALS } from '@/shared/materials/materials';
import type { PaletteName } from '@/shared/palettes';

/** The picture is 1080 wide, 760 tall, and its rim peaks 26 below the top. */
const PICTURE = { width: 1080, height: 760, rim: 26 } as const;
const FADE_START = 0.28;
const FADED_OPACITY = 'e0';

type RecordHorizonProps = {
  /** Width of the window the rim spans. */
  readonly width: number;
  /** How far down the parent the rim peaks. */
  readonly top: number;
  readonly height: number;
  /** Quietens the material lower down, under buttons. */
  readonly isFaded?: boolean;
  /** Shows another theme's record, for theme previews. */
  readonly themeName?: PaletteName;
  /** Replaces the still picture, such as with a turning record. */
  readonly children?: ReactNode;
};

/** The edge of a record too large to see whole. Clipped by a real circle so its rim stays sharp. */
export function RecordHorizon({
  width,
  top,
  height,
  isFaded = false,
  themeName,
  children,
}: RecordHorizonProps): ReactElement {
  const palette = usePalette();
  const radius = rimRadius(width);
  const scale = width / PICTURE.width;
  const { background } = palette.colors;
  return (
    <View pointerEvents="none" style={[styles.window, { top, width, height }]}>
      <View
        style={[
          styles.record,
          {
            left: width / 2 - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
          },
        ]}
      >
        {children ?? (
          <Picture
            source={MATERIALS[themeName ?? palette.name].arc}
            contentFit="fill"
            style={{
              position: 'absolute',
              left: radius - width / 2,
              top: -PICTURE.rim * scale,
              width,
              height: PICTURE.height * scale,
            }}
          />
        )}
      </View>
      {isFaded ? (
        <LinearGradient
          colors={[`${background}00`, `${background}${FADED_OPACITY}`]}
          locations={[FADE_START, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  window: {
    position: 'absolute',
    left: 0,
    overflow: 'hidden',
  },
  record: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
});
