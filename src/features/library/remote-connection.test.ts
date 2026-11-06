import { beforeEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

const secureCredentials = { ...(await import('@/lib/secure-credentials')) };
let savedConnections: Readonly<Record<string, unknown>> = {};

await mockModuleForFile('@/lib/secure-credentials', () => ({
  ...secureCredentials,
  loadConnection: async <C>(key: string): Promise<C | null> =>
    (savedConnections[key] as C | undefined) ?? null,
}));

const { withRemoteConnection } = await import('./remote-connection');

const OPERATION = {
  jellyfin: async () => 'jellyfin result',
  subsonic: async () => 'subsonic result',
};

beforeEach(() => {
  savedConnections = {};
});

describe('withRemoteConnection', () => {
  it('runs the operation for the requested source with its stored connection', async () => {
    // Given a stored Subsonic connection
    savedConnections = { 'subsonic.connection': { serverUrl: 'https://sonic.example.com' } };

    // When a Subsonic operation runs
    const result = await withRemoteConnection('subsonic', OPERATION);

    // Then the Subsonic branch produces the result
    expect(result).toBe('subsonic result');
  });

  it('rejects when the source has no stored connection', async () => {
    // Given no stored Jellyfin connection

    // When a Jellyfin operation runs
    const result = withRemoteConnection('jellyfin', OPERATION);

    // Then it fails with the missing-connection message
    await expect(result).rejects.toThrow('Jellyfin connection is missing.');
  });
});
