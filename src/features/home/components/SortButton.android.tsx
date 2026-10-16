import checkIcon from '@expo/material-symbols/check.xml';
import moreHorizIcon from '@expo/material-symbols/more_horiz.xml';
import {
  DropdownMenu,
  DropdownMenuItem,
  FilledIconButton,
  Icon,
  Text,
} from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';
import { useState } from 'react';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { useTheme } from '@/shared/hooks/use-theme';
import { ControlButtonSize } from '@/shared/theme';
import { getSortOptionLabel, getSortSelectionLabel } from '../sort.service';
import type { SortButtonProps } from './sort-button.types';

export function SortButton({
  dateLabel,
  onSelect,
  options,
  selection,
  style,
}: SortButtonProps): ReactElement {
  const [isExpanded, setIsExpanded] = useState(false);
  const currentLabel = getSortSelectionLabel(selection);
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
              contentDescription={`Sort tracks, currently ${currentLabel}`}
            />
          </FilledIconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {options.map((option) => {
            const optionLabel = getSortOptionLabel(option, dateLabel);
            const isSelected =
              option.selection.sort === selection.sort &&
              option.selection.direction === selection.direction;

            return (
              <DropdownMenuItem
                key={`${option.label}-${option.selection.direction}`}
                onClick={() => {
                  setIsExpanded(false);
                  onSelect(option.selection);
                }}
              >
                <DropdownMenuItem.Text>
                  <Text>{optionLabel}</Text>
                </DropdownMenuItem.Text>
                {isSelected ? (
                  <DropdownMenuItem.TrailingIcon>
                    <Icon source={checkIcon} size={20} contentDescription="Selected" />
                  </DropdownMenuItem.TrailingIcon>
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenu.Items>
      </DropdownMenu>
    </ThemedHost>
  );
}
