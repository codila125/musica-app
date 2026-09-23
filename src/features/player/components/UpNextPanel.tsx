import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

type UpNextPanelProps = {
  readonly currentTrack: Track;
  readonly upcomingTracks: readonly Track[];
  readonly onSelectTrack: (track: Track) => void;
};

function QueueTrackRow({
  track,
  onPress,
}: {
  readonly track: Track;
  readonly onPress?: () => void;
}): ReactElement {
  const content = (
    <>
      <TrackArtwork track={track} />
      <View style={styles.trackText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {track.title}
        </ThemedText>
        {track.artist ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {track.artist}
          </ThemedText>
        ) : null}
      </View>
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${track.title}`}
      onPress={onPress}
      style={styles.trackRow}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.trackRow}>{content}</View>
  );
}

export function UpNextPanel({
  currentTrack,
  upcomingTracks,
  onSelectTrack,
}: UpNextPanelProps): ReactElement {
  return (
    <View testID="up-next-content">
      <ThemedText type="smallBold" themeColor="textSecondary">
        Currently playing
      </ThemedText>
      <QueueTrackRow track={currentTrack} />
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.nextHeading}>
        Next in queue
      </ThemedText>
      {upcomingTracks.length > 0 ? (
        upcomingTracks.map((track) => (
          <QueueTrackRow key={track.id} track={track} onPress={() => onSelectTrack(track)} />
        ))
      ) : (
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptyMessage}>
          No upcoming tracks
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  trackRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  trackText: {
    flex: 1,
  },
  nextHeading: {
    marginTop: Spacing.four,
  },
  emptyMessage: {
    paddingVertical: Spacing.three,
  },
});
