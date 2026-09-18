import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/shared/hooks/use-theme';

const SHUFFLE_SYMBOL = { ios: 'shuffle', android: 'shuffle', web: 'shuffle' } as const;
const ACTIVE_BACKGROUND_COLOR = '#D0BCFF';

type ShuffleButtonProps = {
  readonly isShuffled: boolean;
  readonly onPress: () => void;
  readonly style?: StyleProp<ViewStyle>;
};

export function ShuffleButton({ isShuffled, onPress, style }: ShuffleButtonProps): ReactElement {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isShuffled ? ACTIVE_BACKGROUND_COLOR : theme.backgroundElement,
        },
        style,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={isShuffled ? 'Shuffle on' : 'Shuffle off'}
    >
      <SymbolView name={SHUFFLE_SYMBOL} size={20} tintColor={theme.text} testID="shuffle-icon" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
  },
  pressed: {
    opacity: 0.7,
  },
});
