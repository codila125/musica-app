import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

type UpNextPanelProps = {
  readonly currentTrack: Track;
  readonly upcomingTracks: readonly Track[];
  readonly onSelectTrack: (track: Track) => void;
  readonly onRemoveTrack?: (track: Track) => void;
};

function QueueTrackRow({
  track,
  onPress,
  onRemove,
}: {
  readonly track: Track;
  readonly onPress?: () => void;
  readonly onRemove?: () => void;
}): ReactElement {
  const theme = useTheme();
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

  return (
    <View style={styles.trackRow}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${track.title}`}
          onPress={onPress}
          style={styles.trackContent}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.trackContent}>{content}</View>
      )}
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${track.title} from Up Next`}
          hitSlop={Spacing.one}
          onPress={onRemove}
          style={styles.removeButton}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={18}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

export function UpNextPanel({
  currentTrack,
  upcomingTracks,
  onSelectTrack,
  onRemoveTrack,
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
          <QueueTrackRow
            key={track.id}
            track={track}
            onPress={() => onSelectTrack(track)}
            onRemove={onRemoveTrack ? () => onRemoveTrack(track) : undefined}
          />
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
    gap: Spacing.one,
  },
  trackContent: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
