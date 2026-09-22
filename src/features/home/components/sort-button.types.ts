import type { StyleProp, ViewStyle } from 'react-native';

import type { SortOption, SortSelection } from '../sort.service';

export type SortButtonProps = {
  readonly options: readonly SortOption[];
  readonly onSelect: (selection: SortSelection) => void;
  readonly selection: SortSelection;
  readonly dateLabel: string;
  readonly style?: StyleProp<ViewStyle>;
};
