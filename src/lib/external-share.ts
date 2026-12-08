import { openURL } from 'expo-linking';
import { Share } from 'react-native';

export function openExternalUrl(url: string): Promise<true> {
  return openURL(url);
}

type ShareSheetContent = { readonly message: string; readonly subject: string };

export async function openShareSheet({ message, subject }: ShareSheetContent): Promise<void> {
  await Share.share({ message, title: subject }, { subject, dialogTitle: 'Share error report' });
}
