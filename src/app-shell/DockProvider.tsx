import { type ReactElement, type ReactNode, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSharedPlayerControls } from '@/features/player/player-context';
import { DockContext, dockFor } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';

type DockProviderProps = {
  /** True on tabs that show no player, so its room is given back to the page. */
  readonly isPlayerHidden: boolean;
  readonly children: ReactNode;
};

/** Tells every screen how much room the nav and player take. */
export function DockProvider({ isPlayerHidden, children }: DockProviderProps): ReactElement {
  const { bottom } = useSafeAreaInsets();
  const layout = useWindowLayout();
  const hasPlayer = useSharedPlayerControls().currentTrack !== null && !isPlayerHidden;
  const dock = useMemo(
    () => dockFor({ layout, bottomInset: bottom, hasPlayer }),
    [bottom, hasPlayer, layout],
  );
  return <DockContext value={dock}>{children}</DockContext>;
}
