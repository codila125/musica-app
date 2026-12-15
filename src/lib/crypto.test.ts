import { describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

const digestCalls: { algorithm: string; value: string }[] = [];

await mockModuleForFile('expo-crypto', () => ({
  CryptoDigestAlgorithm: { MD5: 'MD5' },
  getRandomBytes: (count: number): Uint8Array => new Uint8Array(count).fill(0xab),
  randomUUID: (): string => '00000000-0000-0000-0000-000000000000',
  digestStringAsync: async (algorithm: string, value: string): Promise<string> => {
    digestCalls.push({ algorithm, value });
    return 'digest-value';
  },
}));

const { md5Hex, randomHex, randomUuid } = await import('./crypto');

describe('crypto', () => {
  it('formats random bytes as lowercase hex', () => {
    // Given random bytes of a known length

    // When they are converted to hex
    const hex = randomHex(4);

    // Then each byte becomes two hex characters
    expect(hex).toBe('abababab');
  });

  it('hashes text with MD5 through the crypto boundary', async () => {
    // Given the text to hash

    // When its MD5 hex digest is requested
    const digest = await md5Hex('password-salt');

    // Then MD5 is applied to the text and its digest is returned
    expect(digest).toBe('digest-value');
    expect(digestCalls).toEqual([{ algorithm: 'MD5', value: 'password-salt' }]);
  });

  it('returns a random UUID for device identification', () => {
    // Given the crypto boundary returns a UUID

    // When a UUID is requested
    const uuid = randomUuid();

    // Then the UUID comes back unchanged
    expect(uuid).toBe('00000000-0000-0000-0000-000000000000');
  });
});
