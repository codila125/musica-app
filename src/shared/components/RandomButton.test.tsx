import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { RandomButton } from './RandomButton';

describe('RandomButton', () => {
  it('calls the handler when pressed', () => {
    // Given a random button with a press handler
    let pressCount = 0;
    render(<RandomButton isLoading={false} onPress={() => (pressCount += 1)} />);

    // When the button is pressed
    fireEvent.click(screen.getByLabelText('Play a random song'));

    // Then the handler runs once
    expect(pressCount).toBe(1);
  });
});
