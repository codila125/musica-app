import { useIsFocused, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { HomeScreen } from '@/features/home/HomeScreen';
import { browseHref } from '@/features/library/browse-route';

export default function HomeRoute(): ReactElement {
  const router = useRouter();
  return (
    <HomeScreen
      isFocused={useIsFocused()}
      onOpenAlbum={(album) => router.push(browseHref('album', album))}
      onOpenArtist={(artist) => router.push(browseHref('artist', artist))}
      onOpenSettings={() => router.navigate('/settings')}
    />
  );
}
