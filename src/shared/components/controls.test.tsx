import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { Button } from './Button';
import { SearchField } from './SearchField';
import { SegmentedChoice } from './SegmentedChoice';
import { Switch } from './Switch';
import { TextField } from './TextField';

const NOTHING = (): void => undefined;

describe('Button', () => {
  it('runs its action when pressed', () => {
    // Given a button
    const handlePress = mock();
    render(<Button label="Create" onPress={handlePress} />);

    // When it is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // Then its action runs once
    expect(handlePress).toHaveBeenCalledTimes(1);
  });

  it('ignores presses while busy', () => {
    // Given a busy button
    const handlePress = mock();
    render(<Button label="Connecting…" isBusy onPress={handlePress} />);

    // When it is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Connecting…' }));

    // Then nothing runs
    expect(handlePress).not.toHaveBeenCalled();
  });
});

describe('Switch', () => {
  it('asks for the opposite value when pressed', () => {
    // Given a switch that is on
    const handleChange = mock();
    render(<Switch value label="Even out volume" onValueChange={handleChange} />);

    // When it is pressed
    fireEvent.click(screen.getByRole('switch', { name: 'Even out volume' }));

    // Then it asks to be off
    expect(handleChange).toHaveBeenCalledWith(false);
  });
});

describe('SegmentedChoice', () => {
  it('marks the current choice and reports another one', () => {
    // Given two choices with the first selected
    const handleSelect = mock();
    render(
      <SegmentedChoice
        label="Order"
        selection="up"
        segments={[
          { value: 'up', label: 'A–Z' },
          { value: 'down', label: 'Z–A' },
        ]}
        onSelect={handleSelect}
      />,
    );

    // When the second is pressed
    fireEvent.click(screen.getByRole('radio', { name: 'Z–A' }));

    // Then the first is marked and the second is reported
    expect(screen.getByRole('radio', { name: 'A–Z' }).getAttribute('aria-checked')).toBe('true');
    expect(handleSelect).toHaveBeenCalledWith('down');
  });
});

describe('TextField', () => {
  it('shows a hidden password on request', () => {
    // Given a password field
    render(<TextField label="Password" isPassword value="secret" onChangeText={NOTHING} />);

    // When the password is revealed
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));

    // Then it can be read and hidden again
    expect(screen.getByLabelText('Password').getAttribute('type')).not.toBe('password');
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeTruthy();
  });
});

describe('SearchField', () => {
  it('offers to clear only once something is typed', () => {
    // Given an empty search
    const handleChangeQuery = mock();
    const props = {
      placeholder: 'Search songs',
      onChangeQuery: handleChangeQuery,
      onSubmit: NOTHING,
      onCancel: NOTHING,
    };
    const { rerender } = render(<SearchField query="" {...props} />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();

    // When something is typed and cleared
    rerender(<SearchField query="love" {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    // Then the query is emptied
    expect(handleChangeQuery).toHaveBeenCalledWith('');
  });
});
