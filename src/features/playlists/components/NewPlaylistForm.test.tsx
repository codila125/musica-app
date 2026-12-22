import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { NewPlaylistForm } from './NewPlaylistForm';

const NOTHING = (): void => {};

describe('NewPlaylistForm', () => {
  it('is ready for typing only once its sheet is open, or Android shows no keyboard', async () => {
    // Given a form in a sheet that has just started to open
    render(<NewPlaylistForm onCreate={async () => true} onCreated={NOTHING} onCancel={NOTHING} />);
    const field = screen.getByLabelText('Name');
    expect(document.activeElement === field).toBe(false);

    // When the sheet has opened

    // Then the name can be typed straight away
    await waitFor(() => expect(document.activeElement === field).toBe(true));
  });

  it('needs a name', () => {
    // Given an empty form
    const handleCreate = mock(async () => true);
    render(<NewPlaylistForm onCreate={handleCreate} onCreated={NOTHING} onCancel={NOTHING} />);

    // When Create is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // Then nothing is made
    expect(handleCreate).not.toHaveBeenCalled();
  });

  it('keeps the name and says so when the playlist can’t be made', async () => {
    // Given a server that refuses
    const handleCreated = mock();
    render(
      <NewPlaylistForm onCreate={async () => false} onCreated={handleCreated} onCancel={NOTHING} />,
    );

    // When a playlist is made
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Workout' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // Then the form explains and stays
    await waitFor(() =>
      expect(screen.getByText('Couldn’t create this playlist. Try again.')).toBeTruthy(),
    );
    expect(screen.getByLabelText('Name').getAttribute('value')).toBe('Workout');
    expect(handleCreated).not.toHaveBeenCalled();
  });
});
