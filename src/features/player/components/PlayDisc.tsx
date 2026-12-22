import { type ReactElement, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Spinner } from '@/shared/components/Spinner';
import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { PressScale } from '@/shared/motion/PressScale';

import { PlayPauseGlyph } from './PlayPauseGlyph';

const GLYPH_SHARE = 0.51;
/** Most songs start sooner than this, so the spinner doesn't flash on every one. */
const LOADING_DELAY_MS = 400;

type PlayDiscProps = {
  readonly size: number;
  readonly isPlaying: boolean;
  readonly isBuffering: boolean;
  readonly onPress: () => void;
};

/** The big play button, made of the sun. */
export function PlayDisc({ size, isPlaying, isBuffering, onPress }: PlayDiscProps): ReactElement {
  const theme = useTheme();
  const isLoadingShown = useIsLoadingShown(isBuffering);
  const glyphSize = Math.round(size * GLYPH_SHARE);
  const circle = { width: size, height: size, borderRadius: size / 2 };
  return (
    <PressScale
      accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
      accessibilityState={{ busy: isLoadingShown }}
      onPress={onPress}
      style={[circle, { boxShadow: `0px 6px 24px ${theme.shadow}` }]}
    >
      <Surface material="play" style={[styles.disc, circle]}>
        {isLoadingShown ? (
          <Spinner testID="playback-loading" size={glyphSize} color="onSun" />
        ) : (
          <PlayPauseGlyph isPlaying={isPlaying} size={glyphSize} color="onSun" />
        )}
      </Surface>
    </PressScale>
  );
}

function useIsLoadingShown(isBuffering: boolean): boolean {
  const [isShown, setIsShown] = useState(false);
  useEffect(() => {
    if (!isBuffering) return;
    const timer = setTimeout(() => setIsShown(true), LOADING_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setIsShown(false);
    };
  }, [isBuffering]);
  return isShown;
}

const styles = StyleSheet.create({
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
