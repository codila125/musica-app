import { Button, HStack, Image, Menu, Section, Spacer, Text } from '@expo/ui/swift-ui';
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
import {
  getSortMenuLabel,
  getSortOptionLabel,
  isSameSortSelection,
} from '@/features/home/sort.service';
import { LIBRARY_VIEW_LABEL } from '@/features/library/library-view';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';
import type { SortButtonProps } from './sort-button.types';

const MENU_BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';

type CheckRowProps = {
  readonly label: string;
  readonly isSelected: boolean;
  readonly onPress: () => void;
};

function CheckRow({ label, isSelected, onPress }: CheckRowProps): ReactElement {
  return (
    <Button
      onPress={onPress}
      modifiers={[
        accessibilityLabel(`${label}${isSelected ? ', selected' : ''}`),
        ...(isSelected ? [accessibilityValue('Selected')] : []),
      ]}
    >
      <HStack spacing={8}>
        <Text>{label}</Text>
        <Spacer />
        {isSelected ? <Image systemName="checkmark" /> : null}
      </HStack>
    </Button>
  );
}

export function SortButton({
  dateLabel,
  onSelect,
  options,
  selection,
  viewMenu,
  style,
}: SortButtonProps): ReactElement {
  const sortRows = options.map((option) => (
    <CheckRow
      key={`${option.label}-${option.selection.direction}`}
      label={getSortOptionLabel(option, dateLabel)}
      isSelected={isSameSortSelection(option.selection, selection)}
      onPress={() => onSelect(option.selection)}
    />
  ));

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
          accessibilityLabel(getSortMenuLabel(options, selection)),
        ]}
      >
        {viewMenu ? (
          <Section title="View">
            {viewMenu.views.map((view) => (
              <CheckRow
                key={view}
                label={LIBRARY_VIEW_LABEL[view]}
                isSelected={view === viewMenu.selection}
                onPress={() => viewMenu.onSelect(view)}
              />
            ))}
          </Section>
        ) : null}
        {viewMenu && sortRows.length > 0 ? <Section title="Sort">{sortRows}</Section> : sortRows}
      </Menu>
    </ThemedHost>
  );
}
