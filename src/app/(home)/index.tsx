import { useIsFocused, useRouter } from 'expo-router';

import { HomeScreen } from '@/features/home/HomeScreen';
import { browseHref } from '@/features/library/browse-route';

export default function HomeRoute() {
  const router = useRouter();
  return (
    <HomeScreen
      isFocused={useIsFocused()}
      onOpenAlbum={(album) => router.push(browseHref('album', album))}
      onOpenArtist={(artist) => router.push(browseHref('artist', artist))}
    />
  );
}
