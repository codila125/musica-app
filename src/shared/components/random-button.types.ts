import type { StyleProp, ViewStyle } from 'react-native';

export type RandomButtonProps = {
  readonly isLoading: boolean;
  readonly onPress: () => void;
  readonly style?: StyleProp<ViewStyle>;
};
