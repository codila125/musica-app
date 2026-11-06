import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';

import { AlbumScreen } from '@/features/library/AlbumScreen';
import { parseBrowseTarget } from '@/features/library/browse-target';

export default function AlbumRoute() {
  const params = useLocalSearchParams<{ source?: string; id?: string; name?: string }>();
  const router = useRouter();
  return (
    <AlbumScreen
      album={parseBrowseTarget(params)}
      isFocused={useIsFocused()}
      onBack={() => router.back()}
    />
  );
}
