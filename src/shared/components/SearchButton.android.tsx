import searchIcon from '@expo/material-symbols/search.xml';
import { ExtendedFloatingActionButton, Icon, Text } from '@expo/ui/jetpack-compose';
import { testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';

import type { SearchButtonProps } from './search-button.types';
import { ThemedHost } from './ThemedHost';

export function SearchButton({ onPress, style }: SearchButtonProps): ReactElement {
  return (
    <ThemedHost matchContents style={style}>
      <ExtendedFloatingActionButton
        expanded
        onClick={onPress}
        modifiers={[testID('search-button')]}
      >
        <ExtendedFloatingActionButton.Icon>
          <Icon source={searchIcon} size={20} contentDescription="Search tracks" />
        </ExtendedFloatingActionButton.Icon>
        <ExtendedFloatingActionButton.Text>
          <Text>Search</Text>
        </ExtendedFloatingActionButton.Text>
      </ExtendedFloatingActionButton>
    </ThemedHost>
  );
}
