import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';
import { usePicture } from '@/features/library/hooks/use-picture';
import { Turning } from '@/features/player/components/Turning';
import { Picture } from '@/shared/components/Picture';
import { RecordDisc } from '@/shared/components/RecordDisc';
import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { arrivalShare } from '@/shared/motion/arrival';
import { REDUCED_FADE_MS } from '@/shared/motion/motion';

const COVER_RADIUS = 18;
/** The record is a little smaller than its cover, so it can hide behind it. */
const RECORD_INSET = 4;
const SLIDE = { start: 0, duration: 900 };
const SLIDE_TURN = 130;
const COVER_FADE_MS = 200;

type AlbumPictureProps = {
  readonly artworkUrl?: string;
  /** False while the album's cover is not known yet. */
  readonly isReady: boolean;
  readonly isPlaying: boolean;
  /** Milliseconds since the album was ready. */
  readonly arrival: SharedValue<number>;
};

/** An album's cover with its record sliding out from behind, or the record alone without a cover. */
export function AlbumPicture({
  artworkUrl,
  isReady,
  isPlaying,
  arrival,
}: AlbumPictureProps): ReactElement {
  const theme = useTheme();
  const isMotionReduced = useReducedMotion();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const size = isPhone ? 214 : 212;
  const cover = usePicture(artworkUrl, size);
  const recordLeft = isPhone ? 144 : 126;
  const recordSize = size - 2 * RECORD_INSET;
  const sliding = useAnimatedStyle(() => {
    if (isMotionReduced) return { opacity: Math.min(1, arrival.get() / REDUCED_FADE_MS) };
    const left = 1 - arrivalShare(arrival.get(), SLIDE);
    return {
      transform: [
        { translateX: -left * (recordLeft - RECORD_INSET) },
        { rotate: `${-left * SLIDE_TURN}deg` },
      ],
    };
  });

  if (isReady && cover.url === undefined) {
    return (
      <Turning isTurning={isPlaying} style={{ width: size, height: size }}>
        <RecordDisc size={size} />
      </Turning>
    );
  }
  return (
    <View style={{ width: recordLeft + recordSize, height: size }}>
      <Animated.View style={[styles.record, { left: recordLeft }, sliding]}>
        <Turning isTurning={isPlaying}>
          <RecordDisc size={recordSize} artworkUrl={cover.url} />
        </Turning>
      </Animated.View>
      <View
        style={[
          styles.cover,
          { width: size, height: size, boxShadow: `10px 0px 26px ${theme.shadow}` },
        ]}
      >
        <Surface material="raised" style={[StyleSheet.absoluteFill, styles.cover]}>
          <Picture
            source={cover.url}
            contentFit="cover"
            transition={COVER_FADE_MS}
            onError={cover.onError}
            style={StyleSheet.absoluteFill}
          />
        </Surface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  record: {
    position: 'absolute',
    top: RECORD_INSET,
  },
  cover: {
    borderRadius: COVER_RADIUS,
  },
});
