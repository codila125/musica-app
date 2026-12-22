import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIBRARY_VIEW_LABEL, type LibraryView } from '@/features/library/library-view';
import { IconButton } from '@/shared/components/IconButton';
import { SearchHeader } from '@/shared/components/SearchHeader';
import type { Search } from '@/shared/hooks/use-search';
import { PAGE_MARGIN } from '@/shared/theme';

import { LibraryViewChips, LibraryViewWords } from './LibraryViewSwitch';

/** Lines the drawn magnifying glass up with the margin, not the tap area around it. */
const SEARCH_BUTTON_SHIFT = 10;

type HomeHeaderProps = {
  /** The views to choose between; empty when the source only has songs. */
  readonly views: readonly LibraryView[];
  readonly view: LibraryView;
  readonly onSelectView: (view: LibraryView) => void;
  readonly search: Search;
};

/** The top of Home: the view words and search button, or the search bar while searching. */
export function HomeHeader({ views, view, onSelectView, search }: HomeHeaderProps): ReactElement {
  const insets = useSafeAreaInsets();
  if (search.isSearching) {
    return (
      <View>
        <SearchHeader
          search={search}
          placeholder={`Search ${LIBRARY_VIEW_LABEL[view].toLowerCase()}`}
        />
        {views.length > 0 ? (
          <LibraryViewChips views={views} selection={view} onSelect={onSelectView} />
        ) : null}
      </View>
    );
  }
  return (
    <View style={[styles.header, { marginTop: insets.top }]}>
      <LibraryViewWords views={views} selection={view} onSelect={onSelectView} />
      <IconButton
        testID="search-button"
        glyph="search"
        glyphSize={27}
        label="Search"
        onPress={search.open}
        style={styles.searchButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_MARGIN,
  },
  searchButton: {
    marginRight: -SEARCH_BUTTON_SHIFT,
  },
});
