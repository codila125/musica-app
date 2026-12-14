import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { Observe } from 'expo-observe';

import { reportUsageError, setUsageSharing, startUsageMonitoring } from './usage-monitoring';

const configureSpy = spyOn(Observe, 'configure');
const setConsentSpy = spyOn(Observe, 'setConsent');
const reportErrorSpy = spyOn(Observe, 'reportError');

afterEach(() => {
  configureSpy.mockClear();
  setConsentSpy.mockClear();
  reportErrorSpy.mockClear();
});

afterAll(() => {
  configureSpy.mockRestore();
  setConsentSpy.mockRestore();
  reportErrorSpy.mockRestore();
});

describe('usage monitoring', () => {
  it('records screen timings without the library content in route parameters', () => {
    // Given usage monitoring has not started

    // When it starts
    startUsageMonitoring();

    // Then routes are measured with their content-naming parameters removed
    expect(configureSpy).toHaveBeenCalledWith({
      errorHandlingEnabled: false,
      integrations: {
        'expo-router': {
          filteredParams: ['id', 'name', 'source', 'kind', 'playlistId', 'playlistName'],
        },
      },
    });
  });

  it('withdraws consent when the listener stops sharing', async () => {
    // Given sharing is on

    // When the listener turns sharing off
    await setUsageSharing(false);

    // Then Observe stops collecting
    expect(setConsentSpy).toHaveBeenCalledWith('not-granted');
  });

  it('grants consent when the listener shares usage data', async () => {
    // Given sharing is off

    // When the listener turns sharing on
    await setUsageSharing(true);

    // Then Observe collects again
    expect(setConsentSpy).toHaveBeenCalledWith('granted');
  });

  it('sends an error with server addresses and logins removed', () => {
    // Given an error naming a Subsonic URL with credentials
    const error = new Error('failed https://music.example.com/rest/ping.view?u=alice&t=abc&s=xyz');

    // When it is reported
    reportUsageError(error);

    // Then Observe receives none of the sensitive parts, in message or stack
    const sent = JSON.stringify(sentError(), ['name', 'message', 'stack']);
    expect(sent).not.toContain('music.example.com');
    expect(sent).not.toContain('alice');
    expect(sent).not.toContain('abc');
    expect(sent).not.toContain('xyz');
  });

  it('keeps the error name when redacting', () => {
    // Given a named error
    const error = new TypeError('bad');

    // When it is reported
    reportUsageError(error);

    // Then the name survives
    expect(sentError().name).toBe('TypeError');
  });

  it('wraps a thrown non-error value as a redacted error', () => {
    // Given a thrown string holding a login
    const thrown = 'token=secret-value rejected';

    // When it is reported
    reportUsageError(thrown);

    // Then Observe receives an Error without the secret
    expect(sentError()).toBeInstanceOf(Error);
    expect(sentError().message).not.toContain('secret-value');
  });
});

function sentError(): Error {
  const [sent] = reportErrorSpy.mock.calls[0] ?? [];
  if (!(sent instanceof Error)) throw new Error('Observe did not receive an Error');
  return sent;
}
