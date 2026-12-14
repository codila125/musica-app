import { useIsFocused } from 'expo-router';
import type { ReactElement } from 'react';

import { OfflineScreen } from '@/features/offline/OfflineScreen';

export default function OfflineRoute(): ReactElement {
  return <OfflineScreen isFocused={useIsFocused()} />;
}
