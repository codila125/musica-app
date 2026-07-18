import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';

import SettingsScreen from '@/app/settings';

describe('SettingsScreen', () => {
  it('shows the Settings heading', () => {
    // Given the settings screen

    // When it is rendered
    render(<SettingsScreen />);

    // Then the Settings heading is visible
    expect(screen.getByText('Settings')).toBeTruthy();
  });
});
