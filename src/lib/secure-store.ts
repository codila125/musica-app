import * as SecureStore from 'expo-secure-store';

/** Reads a string from secure storage, or null when the key holds no value. */
export async function readSecureValue(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

/** Writes a string to secure storage under the given key. */
export async function writeSecureValue(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

/** Reads a string from secure storage without waiting, for state that is read synchronously. */
export function readSecureValueSync(key: string): string | null {
  return SecureStore.getItem(key);
}

/** Writes a string to secure storage without waiting. */
export function writeSecureValueSync(key: string, value: string): void {
  SecureStore.setItem(key, value);
}

/** Deletes the value stored under the given key. */
export async function deleteSecureValue(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}
