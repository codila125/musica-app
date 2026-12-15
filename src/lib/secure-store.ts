import * as SecureStore from 'expo-secure-store';

/** Reads a string from secure storage, or null when the key holds no value. */
export async function readSecureValue(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

/** Writes a string to secure storage under the given key. */
export async function writeSecureValue(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

/** Deletes the value stored under the given key. */
export async function deleteSecureValue(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}
