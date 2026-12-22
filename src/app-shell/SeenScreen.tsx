import { useIsFocused } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';

import { AmbientMotionScope } from '@/shared/motion/ambient-motion';

/** Wraps each screen of a navigator, so decorations on the ones in the background stand still. */
export function SeenScreen({ children }: { readonly children: ReactNode }): ReactElement {
  return <AmbientMotionScope isSeen={useIsFocused()}>{children}</AmbientMotionScope>;
}
