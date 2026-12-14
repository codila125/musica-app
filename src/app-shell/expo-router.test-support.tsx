import type { ReactElement, ReactNode } from 'react';

type ExpoRouterMockOptions = {
  readonly isFocused?: () => boolean;
};

function PassthroughThemeProvider({ children }: { readonly children: ReactNode }): ReactElement {
  return <>{children}</>;
}

/**
 * Bun cannot add exports to an `expo-router` mock registered earlier by another file, so every test
 * file that mocks `expo-router` registers this same export set, whatever order the files run in.
 */
export function makeExpoRouterMock({
  isFocused = () => true,
}: ExpoRouterMockOptions = {}): Record<string, unknown> {
  return {
    ThemeProvider: PassthroughThemeProvider,
    useIsFocused: isFocused,
  };
}
