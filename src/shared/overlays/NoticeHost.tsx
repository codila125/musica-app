import { type ReactElement, useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDock } from '@/shared/layout/dock';
import { Rise } from '@/shared/motion/Rise';

import { NoticeCard } from './NoticeCard';
import { dismissNotice, getNotice, subscribeToNotice } from './notice.store';

const SHOWN_MS = 5000;
/** Long enough to read the problem and reach the button. */
const SHOWN_WITH_ACTION_MS = 9000;
const EDGE = 14;

/** Shows the current notice just above the player. One per app, in the shell. */
export function NoticeHost(): ReactElement | null {
  const dock = useDock();
  const notice = useSyncExternalStore(subscribeToNotice, getNotice, getNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => dismissNotice(notice.id),
      notice.action ? SHOWN_WITH_ACTION_MS : SHOWN_MS,
    );
    return () => clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;
  const { action } = notice;
  const handlePressAction = (): void => {
    dismissNotice(notice.id);
    action?.onPress();
  };
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.area,
        {
          left: dock.left + EDGE,
          right: dock.right + EDGE,
          bottom: dock.nav + dock.player + EDGE,
        },
      ]}
    >
      <Rise key={notice.id} distance={24} style={styles.card}>
        <NoticeCard
          glyph={notice.glyph}
          title={notice.title}
          message={notice.message}
          action={action ? { label: action.label, onPress: handlePressAction } : undefined}
        />
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    position: 'absolute',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 520,
  },
});
