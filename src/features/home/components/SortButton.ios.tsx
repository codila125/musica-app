import { Button, HStack, Host, Image, Menu, Spacer, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

import { HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';

import { SortDirection } from '../sort.service';
import type { SortButtonProps } from './sort-button.types';

const MENU_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';

export function SortButton({ onSelect, options, style }: SortButtonProps): ReactElement {
  return (
    <Host matchContents style={style}>
      <Menu
        label="Sort tracks"
        systemImage="arrow.up.arrow.down"
        testID="sort-button"
        modifiers={[
          buttonStyle(MENU_BUTTON_STYLE),
          buttonBorderShape('circle'),
          frame({ width: 56, height: 56 }),
          labelStyle('iconOnly'),
        ]}
      >
        {options.map((option) => (
          <Button
            key={`${option.label}-${option.selection.direction}`}
            onPress={() => onSelect(option.selection)}
            modifiers={[accessibilityLabel(`${option.label} ${option.selection.direction}`)]}
          >
            <HStack spacing={8}>
              <Text>{option.label}</Text>
              <Spacer />
              <Image
                systemName={
                  option.selection.direction === SortDirection.Ascending
                    ? 'arrow.up'
                    : 'arrow.down'
                }
              />
            </HStack>
          </Button>
        ))}
      </Menu>
    </Host>
  );
}
