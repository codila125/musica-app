import searchIcon from '@expo/material-symbols/search.xml';
import { ExtendedFloatingActionButton, Host, Icon, Text } from '@expo/ui/jetpack-compose';
import { clip, Shapes, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';

import type { SearchButtonProps } from './search-button.types';

export function SearchButton({ onPress, style }: SearchButtonProps): ReactElement {
  return (
    <Host matchContents style={style}>
      <ExtendedFloatingActionButton
        expanded
        onClick={onPress}
        modifiers={[clip(Shapes.Material.Pill), testID('search-button')]}
      >
        <ExtendedFloatingActionButton.Icon>
          <Icon source={searchIcon} size={20} contentDescription="Search tracks" />
        </ExtendedFloatingActionButton.Icon>
        <ExtendedFloatingActionButton.Text>
          <Text>Search</Text>
        </ExtendedFloatingActionButton.Text>
      </ExtendedFloatingActionButton>
    </Host>
  );
}
