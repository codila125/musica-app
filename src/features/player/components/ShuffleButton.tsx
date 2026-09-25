import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

import { SHUFFLE_BUTTON_SIZE, type ShuffleButtonProps } from './shuffle-button.types';

export function ShuffleButton({ playbackMode, onPress }: ShuffleButtonProps): ReactElement {
  const theme = useTheme();
  const isRepeatMode = playbackMode === 'repeat';
  const isModeActive = playbackMode !== 'normal';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isRepeatMode
          ? 'Repeat current track'
          : playbackMode === 'shuffle'
            ? 'Shuffle on'
            : 'Shuffle off'
      }
      accessibilityHint="Cycles through shuffle, repeat current track, and normal playback"
      accessibilityState={{ checked: isModeActive }}
      hitSlop={Spacing.two}
      onPress={onPress}
      style={styles.button}
      testID="shuffle-button"
    >
      <SymbolView
        name={
          isRepeatMode
            ? { ios: 'repeat.1', android: 'repeat_one', web: 'repeat_one' }
            : { ios: 'shuffle', android: 'shuffle', web: 'shuffle' }
        }
        size={SHUFFLE_BUTTON_SIZE}
        style={styles.icon}
        tintColor={isModeActive ? theme.text : theme.textSecondary}
        testID="shuffle-icon"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: SHUFFLE_BUTTON_SIZE,
    height: SHUFFLE_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: SHUFFLE_BUTTON_SIZE,
    height: SHUFFLE_BUTTON_SIZE,
  },
});
