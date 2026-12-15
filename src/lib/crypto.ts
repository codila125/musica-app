import * as Crypto from 'expo-crypto';

/** Random bytes formatted as lowercase hex, enough for a request salt. */
export function randomHex(byteCount: number): string {
  return Array.from(Crypto.getRandomBytes(byteCount), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/** Lowercase hex MD5 digest of the given text. */
export function md5Hex(value: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, value);
}

/** Random UUID for identifying this device to a server. */
export function randomUuid(): string {
  return Crypto.randomUUID();
}
