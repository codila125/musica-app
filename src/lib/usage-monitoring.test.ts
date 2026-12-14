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

  it('reports a caught error to Observe', () => {
    // Given an error the app caught
    const error = new Error('boom');

    // When it is reported
    reportUsageError(error);

    // Then Observe records it
    expect(reportErrorSpy).toHaveBeenCalledWith(error);
  });
});
