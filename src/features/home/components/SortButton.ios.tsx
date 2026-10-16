import { Button, HStack, Image, Menu, Spacer, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  frame,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';
import { getSortOptionLabel, getSortSelectionLabel } from '../sort.service';
import type { SortButtonProps } from './sort-button.types';

const MENU_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';

export function SortButton({
  dateLabel,
  onSelect,
  options,
  selection,
  style,
}: SortButtonProps): ReactElement {
  const currentLabel = getSortSelectionLabel(selection);

  return (
    <ThemedHost
      matchContents
      style={[style, { width: ControlButtonSize, height: ControlButtonSize }]}
    >
      <Menu
        label="Sort tracks"
        systemImage="ellipsis"
        testID="sort-button"
        modifiers={[
          buttonStyle(MENU_BUTTON_STYLE),
          controlSize('extraLarge'),
          buttonBorderShape('circle'),
          frame({ width: ControlButtonSize, height: ControlButtonSize }),
          labelStyle('iconOnly'),
          accessibilityLabel(`Sort tracks, currently ${currentLabel}`),
        ]}
      >
        {options.map((option) => {
          const optionLabel = getSortOptionLabel(option, dateLabel);
          const isSelected =
            option.selection.sort === selection.sort &&
            option.selection.direction === selection.direction;

          return (
            <Button
              key={`${option.label}-${option.selection.direction}`}
              onPress={() => onSelect(option.selection)}
              modifiers={[
                accessibilityLabel(`${optionLabel}${isSelected ? ', selected' : ''}`),
                ...(isSelected ? [accessibilityValue('Selected')] : []),
              ]}
            >
              <HStack spacing={8}>
                <Text>{optionLabel}</Text>
                <Spacer />
                {isSelected ? <Image systemName="checkmark" /> : null}
              </HStack>
            </Button>
          );
        })}
      </Menu>
    </ThemedHost>
  );
}
