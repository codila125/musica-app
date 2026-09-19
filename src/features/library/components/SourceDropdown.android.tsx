import keyboardArrowDownIcon from '@expo/material-symbols/keyboard_arrow_down.xml';
import {
  Button,
  DropdownMenu,
  DropdownMenuItem,
  Host,
  Icon,
  Shape,
  Text,
} from '@expo/ui/jetpack-compose';
import { testID } from '@expo/ui/jetpack-compose/modifiers';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { SOURCE_LABEL } from '../source.service';
import { SOURCE_DROPDOWN_STYLES } from './source-dropdown.styles';
import type { SourceDropdownProps } from './source-dropdown.types';

export function SourceDropdown({
  activeSource,
  available,
  onSelect,
}: SourceDropdownProps): ReactElement {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <View style={SOURCE_DROPDOWN_STYLES.container}>
      <Host matchContents>
        <DropdownMenu expanded={isExpanded} onDismissRequest={() => setIsExpanded(false)}>
          <DropdownMenu.Trigger>
            <Button
              onClick={() => setIsExpanded(true)}
              shape={Shape.Pill({})}
              modifiers={[testID('source-dropdown')]}
            >
              <Text>{SOURCE_LABEL[activeSource]}</Text>
              <Icon source={keyboardArrowDownIcon} size={18} contentDescription="Select source" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Items>
            {available.map((source) => (
              <DropdownMenuItem
                key={source}
                onClick={() => {
                  setIsExpanded(false);
                  onSelect(source);
                }}
              >
                <DropdownMenuItem.Text>
                  <Text>{SOURCE_LABEL[source]}</Text>
                </DropdownMenuItem.Text>
              </DropdownMenuItem>
            ))}
          </DropdownMenu.Items>
        </DropdownMenu>
      </Host>
    </View>
  );
}
