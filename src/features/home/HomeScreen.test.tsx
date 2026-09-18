import { describe, expect, it } from 'bun:test';
import { render, screen, waitFor } from '@testing-library/react';

import { HomeScreen } from './HomeScreen';

describe('HomeScreen', () => {
  it('points to Settings when no source is available', async () => {
    // Given no local permission and no remote connections (test stubs)

    // When the home screen renders
    render(<HomeScreen />);

    // Then it hints at setting up a source in Settings
    await waitFor(() => expect(screen.getByText(/settings/i)).toBeTruthy());
  });
});
