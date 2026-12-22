import { useIsFocused, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { OfflineScreen } from '@/features/offline/OfflineScreen';

export default function OfflineRoute(): ReactElement {
  const router = useRouter();
  return <OfflineScreen isFocused={useIsFocused()} onBrowseSongs={() => router.navigate('/')} />;
}
