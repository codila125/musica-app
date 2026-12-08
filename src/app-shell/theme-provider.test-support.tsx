import type { ReactElement, ReactNode } from 'react';

/**
 * Bun cannot add exports to an `expo-router` mock registered earlier by another file, so every test
 * file that mocks `expo-router` includes this passthrough to keep the root layout importable.
 */
export function PassthroughThemeProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return <>{children}</>;
}
