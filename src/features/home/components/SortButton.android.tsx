import checkIcon from '@expo/material-symbols/check.xml';
import moreHorizIcon from '@expo/material-symbols/more_horiz.xml';
import {
  DropdownMenu,
  DropdownMenuItem,
  FilledIconButton,
  HorizontalDivider,
  Icon,
  Text,
} from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';
import { useState } from 'react';
import {
  getSortMenuLabel,
  getSortOptionLabel,
  isSameSortSelection,
} from '@/features/home/sort.service';
import { LIBRARY_VIEW_LABEL } from '@/features/library/library-view';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { useTheme } from '@/shared/hooks/use-theme';
import { ControlButtonSize } from '@/shared/theme';
import type { SortButtonProps } from './sort-button.types';

type CheckItemProps = {
  readonly label: string;
  readonly isSelected: boolean;
  readonly onClick: () => void;
};

function CheckItem({ label, isSelected, onClick }: CheckItemProps): ReactElement {
  return (
    <DropdownMenuItem onClick={onClick}>
      <DropdownMenuItem.Text>
        <Text>{label}</Text>
      </DropdownMenuItem.Text>
      {isSelected ? (
        <DropdownMenuItem.TrailingIcon>
          <Icon source={checkIcon} size={20} contentDescription="Selected" />
        </DropdownMenuItem.TrailingIcon>
      ) : null}
    </DropdownMenuItem>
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
  const [isExpanded, setIsExpanded] = useState(false);
  const theme = useTheme();

  return (
    <ThemedHost matchContents style={style}>
      <DropdownMenu expanded={isExpanded} onDismissRequest={() => setIsExpanded(false)}>
        <DropdownMenu.Trigger>
          <FilledIconButton
            onClick={() => setIsExpanded(true)}
            colors={{
              containerColor: theme.backgroundSelected,
              contentColor: theme.text,
            }}
            modifiers={[size(ControlButtonSize, ControlButtonSize), testID('sort-button')]}
          >
            <Icon
              source={moreHorizIcon}
              size={20}
              contentDescription={getSortMenuLabel(options, selection)}
            />
          </FilledIconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {viewMenu?.views.map((view) => (
            <CheckItem
              key={view}
              label={LIBRARY_VIEW_LABEL[view]}
              isSelected={view === viewMenu.selection}
              onClick={() => {
                setIsExpanded(false);
                viewMenu.onSelect(view);
              }}
            />
          ))}
          {viewMenu && options.length > 0 ? <HorizontalDivider /> : null}
          {options.map((option) => (
            <CheckItem
              key={`${option.label}-${option.selection.direction}`}
              label={getSortOptionLabel(option, dateLabel)}
              isSelected={isSameSortSelection(option.selection, selection)}
              onClick={() => {
                setIsExpanded(false);
                onSelect(option.selection);
              }}
            />
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </ThemedHost>
  );
}
