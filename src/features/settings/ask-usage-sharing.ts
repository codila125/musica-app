import { Alert } from 'react-native';
import type { UsageSharingChoice } from '@/features/settings/usage-sharing-preferences';

const TITLE = 'Help improve Musica?';
const MESSAGE =
  'Share anonymous crash reports and performance data (like launch and screen load times) with the developer through Expo. Your music, server addresses and logins are never sent. You can change this any time in Settings.';

/** Asks once whether to share usage and crash data; the alert cannot be dismissed unanswered. */
export function askUsageSharing(save: (choice: UsageSharingChoice) => Promise<void>): void {
  const answer = (choice: UsageSharingChoice): void => {
    save(choice).catch((error: unknown) =>
      console.warn('Failed to save the usage sharing choice', error),
    );
  };
  Alert.alert(
    TITLE,
    MESSAGE,
    [
      { text: "Don't share", style: 'cancel', onPress: () => answer('declined') },
      { text: 'Share', onPress: () => answer('shared') },
    ],
    { cancelable: false },
  );
}
