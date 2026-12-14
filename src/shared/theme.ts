import { Platform } from 'react-native';

import type { Palette } from '@/shared/palettes';

export type ThemeColor = keyof Palette['colors'];

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const HAS_NATIVE_GLASS_EFFECT: boolean =
  Platform.OS === 'ios' && Number(Platform.Version) >= 26;
export const ControlButtonSize = 56;
/** Content height of the native tab bar, mirrored by Home's overlay controls. */
export const TabBarHeight: number = Platform.select({ ios: 49, android: 56 }) ?? 49;
export const MaxContentWidth = 800;
