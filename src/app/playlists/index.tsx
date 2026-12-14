import { type Href, useIsFocused, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { PlaylistsScreen } from '@/features/playlists/PlaylistsScreen';
import type { PlaylistCollectionRoute } from '@/features/playlists/playlist.types';

export default function PlaylistsRoute(): ReactElement {
  const router = useRouter();

  function handleOpenCollection(collection: PlaylistCollectionRoute): void {
    // The offline Expo CLI cannot refresh the generated typed-route union.
    router.push({
      pathname: '/playlists/collection',
      params:
        collection.kind === 'favorites'
          ? { kind: collection.kind, source: collection.source }
          : {
              kind: collection.kind,
              source: collection.source,
              playlistId: collection.playlistId,
              playlistName: collection.playlistName,
            },
    } as unknown as Href);
  }

  return <PlaylistsScreen isFocused={useIsFocused()} onOpenCollection={handleOpenCollection} />;
}
