import type { StyleProp, ViewStyle } from 'react-native';

export type ShuffleButtonProps = {
  readonly isShuffled: boolean;
  readonly onPress: () => void;
  readonly style?: StyleProp<ViewStyle>;
};
