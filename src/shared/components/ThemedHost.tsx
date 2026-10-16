import { Host, type UniversalHostProps } from '@expo/ui';
import type { ReactElement } from 'react';

import { usePalette } from '@/shared/hooks/use-theme';
import type { Palette } from '@/shared/palettes';

type HostTheme = Required<Pick<UniversalHostProps, 'colorScheme' | 'seedColor'>>;

/** SwiftUI uses the seed as its tint; Compose derives its Material palette from it. */
export function hostThemeFor({ scheme, colors }: Palette): HostTheme {
  return { colorScheme: scheme, seedColor: colors.accent };
}

/** Native-control host whose tint and appearance come from the active palette. */
export function ThemedHost(props: UniversalHostProps): ReactElement {
  return <Host {...hostThemeFor(usePalette())} {...props} />;
}
