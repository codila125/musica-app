import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';

import { NoticeHost } from './NoticeHost';
import { dismissNotice, getNotice, showNotice } from './notice.store';
import { Sheet } from './Sheet';
import { SheetAction } from './SheetAction';

const NOTHING = (): void => undefined;

afterEach(() => {
  act(() => {
    const notice = getNotice();
    if (notice) dismissNotice(notice.id);
  });
});

describe('Sheet', () => {
  it('shows its content only while open', () => {
    // Given an open sheet
    const { rerender } = render(
      <Sheet isOpen label="Sort songs" onClose={NOTHING}>
        <Text>Title</Text>
      </Sheet>,
    );
    expect(screen.getByText('Title')).toBeTruthy();

    // When it closes
    rerender(
      <Sheet isOpen={false} label="Sort songs" onClose={NOTHING}>
        <Text>Title</Text>
      </Sheet>,
    );

    // Then its content is gone
    expect(screen.queryByText('Title')).toBeNull();
  });

  it('closes when the page behind it is pressed', () => {
    // Given an open sheet
    const handleClose = mock();
    render(
      <Sheet isOpen label="Sort songs" onClose={handleClose}>
        <Text>Title</Text>
      </Sheet>,
    );

    // When the shade is pressed
    fireEvent.click(screen.getByLabelText('Close'));

    // Then it asks to close
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the question has to be answered', () => {
    // Given a sheet that can't be dismissed
    const handleClose = mock();
    render(
      <Sheet isOpen isDismissible={false} label="Question" onClose={handleClose}>
        <Text>Share?</Text>
      </Sheet>,
    );

    // When the shade is pressed
    fireEvent.click(screen.getByLabelText('Close'));

    // Then it does not close
    expect(handleClose).not.toHaveBeenCalled();
  });
});

describe('SheetAction', () => {
  it('ignores presses while busy', () => {
    // Given an action that is already running
    const handlePress = mock();
    render(
      <SheetAction glyph="download" label="Downloading…" order={0} isBusy onPress={handlePress} />,
    );

    // When it is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Downloading…' }));

    // Then nothing runs
    expect(handlePress).not.toHaveBeenCalled();
  });
});

describe('NoticeHost', () => {
  it('shows a problem and goes away once its action is used', () => {
    // Given a problem with a way to retry
    const handleRetry = mock();
    render(<NoticeHost />);
    act(() =>
      showNotice({
        glyph: 'error',
        title: 'Couldn’t download “AIZO”',
        action: { label: 'Try again', onPress: handleRetry },
      }),
    );
    expect(screen.getByText('Couldn’t download “AIZO”')).toBeTruthy();

    // When the action is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Then it retries and the notice is gone
    expect(handleRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Couldn’t download “AIZO”')).toBeNull();
  });
});
