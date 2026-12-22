import { memo, type NamedExoticComponent } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/shared/components/IconButton';
import { PressScale } from '@/shared/motion/PressScale';
import type { SheetAnchor } from '@/shared/overlays/sheet-position';
import { PAGE_MARGIN } from '@/shared/theme';
import type { PlaylistSummary } from '@/shared/types/playlist';

import { PlaylistSummaryLine } from './PlaylistSummaryLine';

type PlaylistRowProps = {
  readonly playlist: PlaylistSummary;
  readonly onPress: (playlist: PlaylistSummary) => void;
  readonly onOpenMenu: (playlist: PlaylistSummary, anchor: SheetAnchor) => void;
};

/** One playlist in the list of them, with its menu at the right. */
export const PlaylistRow: NamedExoticComponent<PlaylistRowProps> = memo(function PlaylistRow({
  playlist,
  onPress,
  onOpenMenu,
}: PlaylistRowProps) {
  return (
    <View style={styles.row}>
      <PressScale
        testID={`playlist-collection-${playlist.id}`}
        onPress={() => onPress(playlist)}
        style={styles.playlist}
      >
        <PlaylistSummaryLine playlist={playlist} />
      </PressScale>
      <IconButton
        testID={`playlist-actions-${playlist.id}`}
        glyph="more-vert"
        glyphSize={22}
        color="textSecondary"
        label={`Actions for playlist ${playlist.name}`}
        onPress={({ nativeEvent }) =>
          onOpenMenu(playlist, { x: nativeEvent.pageX, y: nativeEvent.pageY })
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  /** The three dots share a column with the ones on every list of songs. */
  row: {
    height: 78,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  playlist: {
    flex: 1,
    height: 78,
    paddingLeft: PAGE_MARGIN,
    paddingRight: 12,
  },
});
