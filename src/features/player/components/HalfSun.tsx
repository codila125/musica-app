import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Surface } from '@/shared/components/Surface';

/** The playhead: a sun with its lower half hidden behind the line it travels on. */
export function HalfSun({ radius }: { readonly radius: number }): ReactElement {
  return (
    <View style={[styles.half, { width: radius * 2, height: radius }]}>
      <Surface
        material="sunSmall"
        style={{ width: radius * 2, height: radius * 2, borderRadius: radius }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  half: {
    overflow: 'hidden',
  },
});
