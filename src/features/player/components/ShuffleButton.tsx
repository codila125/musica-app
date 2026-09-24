import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

import { SHUFFLE_BUTTON_SIZE, type ShuffleButtonProps } from './shuffle-button.types';

export function ShuffleButton({ isShuffled, onPress }: ShuffleButtonProps): ReactElement {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isShuffled ? 'Shuffle on' : 'Shuffle off'}
      accessibilityState={{ checked: isShuffled }}
      hitSlop={Spacing.two}
      onPress={onPress}
      style={styles.button}
      testID="shuffle-button"
    >
      <SymbolView
        name={{ ios: 'shuffle', android: 'shuffle', web: 'shuffle' }}
        size={SHUFFLE_BUTTON_SIZE}
        style={styles.icon}
        tintColor={isShuffled ? theme.text : theme.textSecondary}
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
