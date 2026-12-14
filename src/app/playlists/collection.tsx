import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { PlaylistCollectionScreen } from '@/features/playlists/PlaylistCollectionScreen';
import { parsePlaylistCollectionRoute } from '@/features/playlists/playlists.service';

export default function PlaylistCollectionRouteScreen(): ReactElement {
  const { kind, source, playlistId, playlistName } = useLocalSearchParams<{
    kind?: string;
    source?: string;
    playlistId?: string;
    playlistName?: string;
  }>();
  const router = useRouter();
  const collection = parsePlaylistCollectionRoute({ kind, source, playlistId, playlistName });

  return (
    <PlaylistCollectionScreen
      collection={collection}
      isFocused={useIsFocused()}
      onBack={() => router.back()}
    />
  );
}
