import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PAGE_MARGIN } from '@/shared/theme';

import { GrainedText } from './GrainedText';
import { IconButton } from './IconButton';

/** Shifts a 44 tap area so the drawn arrow, not the box around it, meets the margin. */
const ARROW_INSET = 6;

type BackHeaderProps = {
  readonly onBack: () => void;
  /** Buttons at the top right, in line with the ones in the list below. */
  readonly children?: ReactNode;
};

/** The back arrow of a page opened from another one. Leaves room for the status bar. */
export function BackHeader({ onBack, children }: BackHeaderProps): ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.back, { marginTop: insets.top }]}>
      <IconButton glyph="arrow-back" glyphSize={25} label="Back" onPress={onBack} />
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

type TitleHeaderProps = {
  readonly title: string;
  readonly children?: ReactNode;
};

/** The large title of a tab's first page. Leaves room for the status bar. */
export function TitleHeader({ title, children }: TitleHeaderProps): ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.title, { marginTop: insets.top }]}>
      <GrainedText type="title" accessibilityRole="header">
        {title}
      </GrainedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: ARROW_INSET,
    paddingRight: ARROW_INSET,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_MARGIN,
  },
});
