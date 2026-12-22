import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DockContext, useDock } from '@/shared/layout/dock';

import { Surface } from './Surface';

type PageProps = {
  readonly children: ReactNode;
  /** Pictures that may run behind the nav, such as the rising sun. */
  readonly backdrop?: ReactNode;
};

/**
 * A screen on the theme's paper or slate, kept clear of a side nav and player panel.
 * Its content sees no side docks, so a full-page message inside it is not inset twice.
 */
export function Page({ children, backdrop }: PageProps): ReactElement {
  const dock = useDock();
  return (
    <Surface material="cloth" style={styles.page}>
      {backdrop}
      <View style={[styles.content, { marginLeft: dock.left, marginRight: dock.right }]}>
        <DockContext value={{ ...dock, left: 0, right: 0 }}>{children}</DockContext>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
