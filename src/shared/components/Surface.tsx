import type { ReactElement } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { Picture } from '@/shared/components/Picture';
import type { MaterialName } from '@/shared/materials/materials';
import { useMaterials } from '@/shared/materials/use-materials';

type SurfaceProps = ViewProps & {
  readonly material: MaterialName;
};

/** A view made of one of the theme's materials. Give it a radius and the material follows. */
export function Surface({ material, style, children, ...rest }: SurfaceProps): ReactElement {
  const materials = useMaterials();
  return (
    <View style={[styles.clip, style]} {...rest}>
      <Picture source={materials[material]} contentFit="cover" style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
