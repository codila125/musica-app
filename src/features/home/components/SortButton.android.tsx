import arrowDownIcon from '@expo/material-symbols/arrow_downward.xml';
import arrowUpIcon from '@expo/material-symbols/arrow_upward.xml';
import sortIcon from '@expo/material-symbols/sort.xml';
import {
  DropdownMenu,
  DropdownMenuItem,
  FilledIconButton,
  Host,
  Icon,
  Text,
  useMaterialColors,
} from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';
import { useState } from 'react';

import { SortDirection } from '../sort.service';
import type { SortButtonProps } from './sort-button.types';

export function SortButton({ onSelect, options, style }: SortButtonProps): ReactElement {
  const [isExpanded, setIsExpanded] = useState(false);
  const materialColors = useMaterialColors();

  return (
    <Host matchContents style={style}>
      <DropdownMenu expanded={isExpanded} onDismissRequest={() => setIsExpanded(false)}>
        <DropdownMenu.Trigger>
          <FilledIconButton
            onClick={() => setIsExpanded(true)}
            colors={{
              containerColor: materialColors.surfaceContainerHighest,
              contentColor: materialColors.onSurfaceVariant,
            }}
            modifiers={[size(56, 56), testID('sort-button')]}
          >
            <Icon source={sortIcon} size={20} contentDescription="Sort tracks" />
          </FilledIconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {options.map((option) => (
            <DropdownMenuItem
              key={`${option.label}-${option.selection.direction}`}
              onClick={() => {
                setIsExpanded(false);
                onSelect(option.selection);
              }}
            >
              <DropdownMenuItem.Text>
                <Text>{option.label}</Text>
              </DropdownMenuItem.Text>
              <DropdownMenuItem.TrailingIcon>
                <Icon
                  source={
                    option.selection.direction === SortDirection.Ascending
                      ? arrowUpIcon
                      : arrowDownIcon
                  }
                  size={20}
                  contentDescription={option.selection.direction}
                />
              </DropdownMenuItem.TrailingIcon>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
}
