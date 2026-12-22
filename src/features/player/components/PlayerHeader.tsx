import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton, TAP_SIZE } from '@/shared/components/IconButton';
import { ThemedText } from '@/shared/components/ThemedText';

import { HEADER_HEIGHT, type PlayerPanel } from './player-layout';

const PANEL_TITLE: Readonly<Record<Exclude<PlayerPanel, null>, string>> = {
  lyrics: 'Lyrics',
  queue: 'Queue',
};

type PlayerHeaderProps = {
  readonly panel: PlayerPanel;
  readonly sourceLabel?: string;
  readonly padding: number;
  readonly onClose: () => void;
};

export function PlayerHeader({
  panel,
  sourceLabel,
  padding,
  onClose,
}: PlayerHeaderProps): ReactElement {
  const playingFrom = sourceLabel ? `Playing from ${sourceLabel}` : 'Now playing';
  return (
    <View style={[styles.header, { paddingHorizontal: padding }]}>
      <IconButton
        glyph="keyboard-arrow-down"
        label="Close player"
        glyphSize={28}
        onPress={onClose}
      />
      <ThemedText
        type="smallBold"
        themeColor="textSecondary"
        numberOfLines={1}
        accessibilityRole="header"
        style={styles.title}
      >
        {panel === null ? playingFrom : PANEL_TITLE[panel]}
      </ThemedText>
      <View style={styles.balance} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
  },
  /** As wide as the button opposite, so the title is centred on the screen. */
  balance: {
    width: TAP_SIZE,
  },
});
