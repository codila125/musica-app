import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Glyph } from '@/shared/components/Glyph';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';

type FirstPlaylistRowProps = {
  readonly onPress: () => void;
};

/** Stands where the first playlist will be, and makes it when pressed. */
export function FirstPlaylistRow({ onPress }: FirstPlaylistRowProps): ReactElement {
  const theme = useTheme();
  return (
    <PressScale onPress={onPress} style={styles.row}>
      <View style={[styles.outline, { borderColor: theme.track }]}>
        <Glyph name="add" size={26} color="textSecondary" />
      </View>
      <View style={styles.words}>
        <ThemedText type="name">Make your first playlist</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Then add songs from any song’s menu.
        </ThemedText>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: PAGE_MARGIN,
  },
  outline: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 32,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  words: {
    flex: 1,
  },
  hint: {
    fontSize: 14,
    lineHeight: 19,
  },
});
