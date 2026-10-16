import { Appearance } from 'react-native';

import type { ColorScheme } from '@/shared/palettes';

export function setNativeAppearance(scheme: ColorScheme | 'unspecified'): void {
  Appearance.setColorScheme(scheme);
}
