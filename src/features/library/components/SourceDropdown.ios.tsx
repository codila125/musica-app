import { Button, Host, Menu } from '@expo/ui/swift-ui';
import { buttonStyle, labelStyle } from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';

import { SOURCE_LABEL } from '../source.service';
import { SOURCE_DROPDOWN_STYLES } from './source-dropdown.styles';
import type { SourceDropdownProps } from './source-dropdown.types';

const MENU_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';

export function SourceDropdown({
  activeSource,
  available,
  onSelect,
}: SourceDropdownProps): ReactElement {
  return (
    <View style={SOURCE_DROPDOWN_STYLES.container}>
      <Host matchContents>
        <Menu
          label={SOURCE_LABEL[activeSource]}
          systemImage="chevron.down"
          testID="source-dropdown"
          modifiers={[buttonStyle(MENU_BUTTON_STYLE), labelStyle('titleAndIcon')]}
        >
          {available.map((source) => (
            <Button key={source} label={SOURCE_LABEL[source]} onPress={() => onSelect(source)} />
          ))}
        </Menu>
      </Host>
    </View>
  );
}
