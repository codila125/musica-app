import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';

import { ArtistScreen } from '@/features/library/ArtistScreen';
import { browseHref } from '@/features/library/browse-route';
import { parseBrowseTarget } from '@/features/library/browse-target';

export default function ArtistRoute() {
  const params = useLocalSearchParams<{ source?: string; id?: string; name?: string }>();
  const router = useRouter();
  return (
    <ArtistScreen
      artist={parseBrowseTarget(params)}
      isFocused={useIsFocused()}
      onBack={() => router.back()}
      onOpenAlbum={(album) => router.push(browseHref('album', album))}
    />
  );
}
