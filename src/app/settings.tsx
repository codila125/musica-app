import { useIsFocused } from 'expo-router';
import type { ReactElement } from 'react';

import { SettingsPage } from '@/features/settings/SettingsPage';

export default function SettingsScreen(): ReactElement {
  return <SettingsPage isFocused={useIsFocused()} />;
}
