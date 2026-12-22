import { SymbolView } from 'expo-symbols';
import { type ReactElement, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

type PlayPauseButtonProps = {
  readonly isPlaying: boolean;
  readonly isBuffering: boolean;
  readonly onPress: () => void;
};

const ICON_SIZE = 22;
/** Most songs start sooner than this, so the indicator doesn't flash on every one. */
const LOADING_DELAY_MS = 400;

export function PlayPauseButton({
  isPlaying,
  isBuffering,
  onPress,
}: PlayPauseButtonProps): ReactElement {
  const theme = useTheme();
  const [isLoadingShown, setIsLoadingShown] = useState(false);

  useEffect(() => {
    if (!isBuffering) return;
    const timer = setTimeout(() => setIsLoadingShown(true), LOADING_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setIsLoadingShown(false);
    };
  }, [isBuffering]);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={Spacing.two}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
      accessibilityState={{ busy: isLoadingShown }}
    >
      {isLoadingShown ? (
        <ActivityIndicator testID="playback-loading" size={ICON_SIZE} color={theme.text} />
      ) : (
        <SymbolView
          name={{
            ios: isPlaying ? 'pause.fill' : 'play.fill',
            android: isPlaying ? 'pause' : 'play_arrow',
            web: isPlaying ? 'pause' : 'play_arrow',
          }}
          size={ICON_SIZE}
          tintColor={theme.text}
        />
      )}
    </Pressable>
  );
}
