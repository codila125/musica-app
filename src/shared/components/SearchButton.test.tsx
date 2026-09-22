import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { SearchButton } from './SearchButton';

describe('SearchButton', () => {
  it('renders a native search icon', () => {
    // Given a search button

    // When it renders
    render(<SearchButton onPress={() => {}} />);

    // Then the search icon is visible
    expect(screen.getByTestId('search-icon')).toBeTruthy();
    expect(screen.getByText('Search')).toBeTruthy();
  });

  it('calls the handler when pressed', () => {
    // Given a search button with a press handler
    let pressCount = 0;

    // When the button is pressed
    render(<SearchButton onPress={() => (pressCount += 1)} />);
    fireEvent.click(screen.getByTestId('search-button'));

    // Then the handler runs once
    expect(pressCount).toBe(1);
  });
});
