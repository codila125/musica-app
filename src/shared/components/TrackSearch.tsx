import type { ReactElement } from 'react';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ControlButtonSize } from '@/shared/theme';

import { SearchButton } from './SearchButton';
import { searchInputWidthFor } from './search-input-width';
import { TrackSearchInput } from './TrackSearchInput';

type TrackSearchProps = {
  readonly onSubmit: (query: string) => void;
};

export function TrackSearch({ onSubmit }: TrackSearchProps): ReactElement {
  const { width: windowWidth } = useWindowDimensions();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputWidth = searchInputWidthFor(windowWidth);

  const handleClear = (): void => {
    setQuery('');
    onSubmit('');
  };

  const handleBlur = (): void => {
    if (query.length === 0) {
      setIsOpen(false);
    }
  };

  return (
    <View style={styles.container}>
      {isOpen ? (
        <TrackSearchInput
          onChangeText={setQuery}
          onBlur={handleBlur}
          onClear={handleClear}
          onSubmit={onSubmit}
          query={query}
          width={searchInputWidth}
        />
      ) : (
        <SearchButton onPress={() => setIsOpen(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    height: ControlButtonSize,
    zIndex: 2,
  },
});
