import type { StyleProp, ViewStyle } from 'react-native';
import type { SortOption, SortSelection } from '@/features/home/sort.service';
import type { LibraryView } from '@/features/library/library-view';

export type ViewMenu = {
  readonly views: readonly LibraryView[];
  readonly selection: LibraryView;
  readonly onSelect: (view: LibraryView) => void;
};

export type SortButtonProps = {
  readonly options: readonly SortOption[];
  readonly onSelect: (selection: SortSelection) => void;
  readonly selection: SortSelection;
  readonly dateLabel: string;
  /** Adds a View section above the sort options when the source can browse more than tracks. */
  readonly viewMenu?: ViewMenu;
  readonly style?: StyleProp<ViewStyle>;
};
