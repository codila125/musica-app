import { afterAll, afterEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { waitFor } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { askUsageSharing } from './ask-usage-sharing';

const alertSpy = spyOn(Alert, 'alert').mockImplementation(() => {});
const warnSpy = spyOn(console, 'warn').mockImplementation(() => undefined);

afterEach(() => {
  alertSpy.mockClear();
  warnSpy.mockClear();
});

afterAll(() => {
  alertSpy.mockRestore();
  warnSpy.mockRestore();
});

function shownButton(label: string): AlertButton {
  const buttons = alertSpy.mock.calls[0]?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === label);
  if (!button) throw new Error(`No ${label} button`);
  return button;
}

describe('askUsageSharing', () => {
  it('asks the listener once, in words that name what is and is not sent', () => {
    // Given a choice that is not yet made

    // When the question is asked
    askUsageSharing(mock(async () => {}));

    // Then the alert explains it and cannot be dismissed without answering
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0]?.[0]).toBe('Help improve Musica?');
    expect(alertSpy.mock.calls[0]?.[1]).toBe(
      'Share anonymous crash reports and performance data (like launch and screen load times) with the developer through Expo. Your music, server addresses and logins are never sent. You can change this any time in Settings.',
    );
    expect(alertSpy.mock.calls[0]?.[3]).toEqual({ cancelable: false });
  });

  it('saves a refusal when the listener declines', () => {
    // Given the question is showing
    const save = mock(async () => {});
    askUsageSharing(save);

    // When they decline
    shownButton("Don't share").onPress?.();

    // Then the refusal is saved and the button reads as cancel
    expect(save).toHaveBeenCalledWith('declined');
    expect(shownButton("Don't share").style).toBe('cancel');
  });

  it('saves an agreement when the listener shares', () => {
    // Given the question is showing
    const save = mock(async () => {});
    askUsageSharing(save);

    // When they agree
    shownButton('Share').onPress?.();

    // Then the agreement is saved
    expect(save).toHaveBeenCalledWith('shared');
  });

  it('warns instead of crashing when the answer cannot be saved', async () => {
    // Given saving fails
    const failure = new Error('storage unavailable');
    askUsageSharing(mock(() => Promise.reject(failure)));

    // When the listener answers
    shownButton('Share').onPress?.();

    // Then the failure is logged
    await waitFor(() =>
      expect(warnSpy).toHaveBeenCalledWith('Failed to save the usage sharing choice', failure),
    );
  });
});
