import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Picture } from '@/shared/components/Picture';

import { useMaterials } from '@/shared/materials/use-materials';

import { pictureUrlFor } from '@/shared/utils/sized-artwork-url';
import { Surface } from './Surface';

type RecordDiscProps = {
  readonly size: number;
  /** Cover shown as the record's label; the sun fills in when there is none. */
  readonly artworkUrl?: string;
  /** How much of the record its label covers. */
  readonly labelRatio?: number;
};

const HOLE_RATIO = 0.032;

/** A whole record with cover art as its label. Also stands in for a missing cover. */
export function RecordDisc({ size, artworkUrl, labelRatio = 0.36 }: RecordDiscProps): ReactElement {
  const materials = useMaterials();
  const labelSize = size * labelRatio;
  const holeSize = Math.max(2, size * HOLE_RATIO);
  return (
    <Surface material="disc" style={[styles.disc, circle(size)]}>
      <View style={[styles.label, circle(labelSize)]}>
        <Picture
          source={artworkUrl ? pictureUrlFor(artworkUrl, labelSize) : materials.sunSmall}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
      </View>
      <Surface material="cloth" style={[styles.hole, circle(holeSize)]} />
    </Surface>
  );
}

function circle(size: number): { width: number; height: number; borderRadius: number } {
  return { width: size, height: size, borderRadius: size / 2 };
}

const styles = StyleSheet.create({
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    overflow: 'hidden',
  },
  hole: {
    position: 'absolute',
  },
});
