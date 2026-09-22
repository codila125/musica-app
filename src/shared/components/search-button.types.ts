import type { StyleProp, ViewStyle } from 'react-native';

export type SearchButtonProps = {
  readonly onPress: () => void;
  readonly style?: StyleProp<ViewStyle>;
};
