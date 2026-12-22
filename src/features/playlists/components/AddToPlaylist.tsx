import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { Glyph } from '@/shared/components/Glyph';
import { TAP_SIZE } from '@/shared/components/IconButton';
import { Spinner } from '@/shared/components/Spinner';
import { ThemedText } from '@/shared/components/ThemedText';
import { PressScale } from '@/shared/motion/PressScale';
import type { PlaylistSummary } from '@/shared/types/playlist';

import { PlaylistSummaryLine } from './PlaylistSummaryLine';

type AddToPlaylistProps = {
  readonly playlists: readonly PlaylistSummary[];
  readonly isLoading: boolean;
  readonly onSelect: (playlist: PlaylistSummary) => void;
  /** Offers "New playlist" when given. */
  readonly onPressNew?: () => void;
};

/** What a sheet shows for choosing the playlist a song goes to. */
export function AddToPlaylist({
  playlists,
  isLoading,
  onSelect,
  onPressNew,
}: AddToPlaylistProps): ReactElement {
  return (
    <View>
      <ThemedText type="sheetTitle" accessibilityRole="header" style={styles.title}>
        Add to playlist
      </ThemedText>
      {isLoading && playlists.length === 0 ? (
        <View style={styles.loading}>
          <Spinner size={34} />
        </View>
      ) : null}
      {playlists.map((playlist) => (
        <PressScale
          key={playlist.id}
          accessibilityLabel={`Add to ${playlist.name}`}
          onPress={() => onSelect(playlist)}
        >
          <View style={styles.row}>
            <PlaylistSummaryLine playlist={playlist} />
            <View style={styles.add}>
              <Glyph name="add" size={23} color="textSecondary" />
            </View>
          </View>
        </PressScale>
      ))}
      {onPressNew ? (
        <Button
          label="New playlist"
          glyph="add"
          size="large"
          onPress={onPressNew}
          style={styles.newPlaylist}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: 6,
  },
  loading: {
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    height: 78,
    flexDirection: 'row',
    alignItems: 'center',
  },
  /** Lines the plus up with the three-dot buttons of the list behind the sheet. */
  add: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    marginRight: -16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPlaylist: {
    marginTop: 10,
  },
});
