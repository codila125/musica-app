import { useIsFocused } from 'expo-router';

import { OfflineScreen } from '@/features/offline/OfflineScreen';

export default function OfflineRoute() {
  return <OfflineScreen isFocused={useIsFocused()} />;
}
