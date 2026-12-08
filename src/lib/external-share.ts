import { openURL } from 'expo-linking';

export function openExternalUrl(url: string): Promise<true> {
  return openURL(url);
}
