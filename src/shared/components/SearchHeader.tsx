import type { ReactElement } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Search } from '@/shared/hooks/use-search';

import { SearchField } from './SearchField';

type SearchHeaderProps = {
  readonly search: Search;
  readonly placeholder: string;
};

/** Takes the page header's place while searching. Leaves room for the status bar. */
export function SearchHeader({ search, placeholder }: SearchHeaderProps): ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ marginTop: insets.top }}>
      <SearchField
        query={search.text}
        onChangeQuery={search.changeText}
        onSubmit={search.submit}
        onCancel={search.close}
        placeholder={placeholder}
      />
    </View>
  );
}
