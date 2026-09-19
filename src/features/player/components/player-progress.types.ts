import type { StyleProp, ViewStyle } from 'react-native';

export type PlayerProgressProps = {
  readonly value: number;
  readonly maximumValue: number;
  readonly disabled: boolean;
  readonly minimumTrackTintColor: string;
  readonly maximumTrackTintColor: string;
  readonly thumbTintColor: string;
  readonly onValueChange: (value: number) => void;
  readonly onValueChangeFinished: () => void;
  readonly style?: StyleProp<ViewStyle>;
};
