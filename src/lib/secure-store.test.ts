import { beforeEach, describe, expect, it } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();
const SecureStore = await import('expo-secure-store');

const {
  deleteSecureValue,
  readSecureValue,
  readSecureValueSync,
  writeSecureValue,
  writeSecureValueSync,
} = await import('./secure-store');

beforeEach(async () => {
  await SecureStore.deleteItemAsync('player.session');
});

describe('secure store', () => {
  it('writes a string value under its key', async () => {
    // Given no stored value

    // When a value is written
    await writeSecureValue('player.session', 'value-1');

    // Then the value is stored under that key
    expect(await SecureStore.getItemAsync('player.session')).toBe('value-1');
  });

  it('reads the string value stored under a key', async () => {
    // Given a stored value
    await SecureStore.setItemAsync('player.session', 'value-1');

    // When the value is read
    const value = await readSecureValue('player.session');

    // Then the stored string is returned
    expect(value).toBe('value-1');
  });

  it('returns null when the key holds no value', async () => {
    // Given an empty store

    // When the value is read
    const value = await readSecureValue('player.session');

    // Then nothing is returned
    expect(value).toBeNull();
  });

  it('deletes the value stored under a key', async () => {
    // Given a stored value
    await SecureStore.setItemAsync('player.session', 'value-1');

    // When the value is deleted
    await deleteSecureValue('player.session');

    // Then the key holds no value
    expect(await readSecureValue('player.session')).toBeNull();
  });

  it('writes and reads a value without waiting', () => {
    // Given a value written synchronously
    writeSecureValueSync('downloads.credentials', 'value-1');

    // When it is read synchronously
    const value = readSecureValueSync('downloads.credentials');

    // Then the stored string is returned
    expect(value).toBe('value-1');
  });
});
