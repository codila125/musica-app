import type { ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { Surface } from '@/shared/components/Surface';

import type { ConnectSplit } from './connect-layout';

/** How much of the record shows below the form on a phone. */
const RECORD_HEIGHT = 200;
/** Room kept between the form and the record. */
const FORM_CLEARANCE = 24;

type ConnectBackdropProps = {
  /** Where the form ends; the record moves down to stay clear of it. */
  readonly formHeight: number;
  /** Null on phones, where the record lies along the bottom. */
  readonly split: ConnectSplit | null;
};

/** The record behind the form: along the bottom of phones, on its side with the sun on wide screens. */
export function ConnectBackdrop({ formHeight, split }: ConnectBackdropProps): ReactElement {
  const { width, height } = useWindowDimensions();
  if (!split) {
    return (
      <RecordHorizon
        width={width}
        top={Math.max(height - RECORD_HEIGHT, formHeight + FORM_CLEARANCE)}
        height={RECORD_HEIGHT}
      />
    );
  }
  const { rimPeak, sunSize } = split;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Surface
        material="sun"
        style={[
          styles.placed,
          {
            left: rimPeak - sunSize / 2,
            top: (height - sunSize) / 2,
            width: sunSize,
            height: sunSize,
            borderRadius: sunSize / 2,
          },
        ]}
      />
      {/* Laid along the window's height, then turned about its middle onto the left edge. */}
      <View
        style={[
          styles.placed,
          styles.onItsSide,
          {
            left: (rimPeak - height) / 2,
            top: (height - rimPeak) / 2,
            width: height,
            height: rimPeak,
          },
        ]}
      >
        <RecordHorizon width={height} top={0} height={rimPeak} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  placed: {
    position: 'absolute',
  },
  onItsSide: {
    transform: [{ rotate: '90deg' }],
  },
});
