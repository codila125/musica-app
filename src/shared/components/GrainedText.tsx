import type { ComponentProps, ReactElement } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { Picture } from '@/shared/components/Picture';

import { useMaterials } from '@/shared/materials/use-materials';

import { ThemedText } from './ThemedText';

type GrainedTextProps = ComponentProps<typeof ThemedText> & {
  readonly containerStyle?: StyleProp<ViewStyle>;
};

/**
 * Large lettering with the theme's grain in it. The grain is flecks in the
 * page's own colour, so it shows on the letters and vanishes beside them; use
 * it straight on a page, not on a card.
 */
export function GrainedText({ containerStyle, ...text }: GrainedTextProps): ReactElement {
  const materials = useMaterials();
  return (
    <View style={containerStyle}>
      <ThemedText {...text} />
      <Picture
        source={materials.fleck}
        contentFit="cover"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
