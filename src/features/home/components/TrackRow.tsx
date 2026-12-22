import { memo, type NamedExoticComponent, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { HighlightedText } from '@/shared/components/HighlightedText';
import { IconButton } from '@/shared/components/IconButton';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { PressScale } from '@/shared/motion/PressScale';
import type { SheetAnchor } from '@/shared/overlays/sheet-position';
import { PAGE_MARGIN } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';

import { NowPlayingBars } from './NowPlayingBars';

const ROW_HEIGHT = 66;
const COVER_SIZE = 48;
const COVER_RADIUS = 9;

type TrackRowProps = {
  readonly track: Track;
  /** Gives the song the selected colour and the small moving bars. */
  readonly isCurrent?: boolean;
  /** Whether the current song is sounding; its bars rest otherwise. */
  readonly isPlaying?: boolean;
  /** Shown instead of the cover, for the songs of one album. */
  readonly number?: number;
  /** Words to pick out in the title and artist. */
  readonly searchQuery?: string;
  readonly onPress: (track: Track) => void;
  /** Shows the three-dot button when given. */
  readonly onOpenMenu?: (track: Track, anchor: SheetAnchor) => void;
};

/** One song of a list. Always the same height, so lists can scroll fast. */
export const TrackRow: NamedExoticComponent<TrackRowProps> = memo(function TrackRow({
  track,
  isCurrent = false,
  isPlaying = false,
  number,
  searchQuery,
  onPress,
  onOpenMenu,
}: TrackRowProps) {
  return (
    <View style={styles.row}>
      <PressScale
        aria-selected={isCurrent}
        onPress={() => onPress(track)}
        style={[styles.song, onOpenMenu ? styles.besideMenu : null]}
      >
        {number === undefined ? (
          <Cover track={track} isCurrent={isCurrent} isPlaying={isPlaying} />
        ) : (
          <View style={styles.number}>
            {isCurrent ? (
              <NowPlayingBars isPlaying={isPlaying} />
            ) : (
              <ThemedText type="name" themeColor="textSecondary" style={styles.digits}>
                {number}
              </ThemedText>
            )}
          </View>
        )}
        <View style={styles.words}>
          <HighlightedText
            text={track.title}
            query={searchQuery}
            type="name"
            themeColor={isCurrent ? 'selected' : 'text'}
            numberOfLines={1}
          />
          {track.artist ? (
            <HighlightedText
              text={track.artist}
              query={searchQuery}
              type="small"
              themeColor="textSecondary"
              numberOfLines={1}
            />
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.digits}>
          {formatDuration(track.durationMs)}
        </ThemedText>
      </PressScale>
      {onOpenMenu ? (
        <IconButton
          testID={`track-actions-${track.id}`}
          glyph="more-vert"
          glyphSize={22}
          color="textSecondary"
          label={`Actions for ${track.title}`}
          onPress={({ nativeEvent }) =>
            onOpenMenu(track, { x: nativeEvent.pageX, y: nativeEvent.pageY })
          }
        />
      ) : null}
    </View>
  );
});

type CoverProps = {
  readonly track: Track;
  readonly isCurrent: boolean;
  readonly isPlaying: boolean;
};

function Cover({ track, isCurrent, isPlaying }: CoverProps): ReactElement {
  const theme = useTheme();
  if (!isCurrent) return <TrackArtwork track={track} size={COVER_SIZE} radius={COVER_RADIUS} />;
  return (
    <View>
      <TrackArtwork track={track} size={COVER_SIZE} radius={COVER_RADIUS} />
      <View
        style={[
          styles.shade,
          {
            backgroundColor: theme.backdrop,
            // Without a cover the song shows a round record.
            borderRadius: track.artworkUrl ? COVER_RADIUS : COVER_SIZE / 2,
          },
        ]}
      >
        <NowPlayingBars isPlaying={isPlaying} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** The three-dot glyph sits on the column every list button shares. */
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  song: {
    flex: 1,
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingLeft: PAGE_MARGIN,
    paddingRight: PAGE_MARGIN - 4,
  },
  besideMenu: {
    paddingRight: 12,
  },
  number: {
    width: 22,
    alignItems: 'center',
  },
  words: {
    flex: 1,
  },
  digits: {
    fontVariant: ['tabular-nums'],
  },
  shade: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
