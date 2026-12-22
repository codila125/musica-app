import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Picture } from '@/shared/components/Picture';

import { useMaterials } from '@/shared/materials/use-materials';

/** A thin strip of the theme's material between settings in one card. */
export function Divider(): ReactElement {
  return <Picture source={useMaterials().line} contentFit="fill" style={styles.line} />;
}

const styles = StyleSheet.create({
  line: {
    alignSelf: 'stretch',
    height: 2,
  },
});
