import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';

type QueueSongProps = { readonly track: Track; readonly coverSize: number };

/** The cover, name and artist of a song that is coming up. */
export function QueueSong({ track, coverSize }: QueueSongProps): ReactElement {
  return (
    <View style={styles.song}>
      <TrackArtwork track={track} size={coverSize} />
      <View style={styles.words}>
        <ThemedText type="name" numberOfLines={1}>
          {track.title}
        </ThemedText>
        {track.artist ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {track.artist}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  song: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  words: {
    flex: 1,
  },
});
