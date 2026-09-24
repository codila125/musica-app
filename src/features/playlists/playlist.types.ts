import type { MusicSource } from '@/features/library/library.types';
import type { PlaylistSource } from './remote-playlists.service';

export type PlaylistCollectionRoute =
  | { readonly kind: 'favorites'; readonly source: MusicSource }
  | {
      readonly kind: 'playlist';
      readonly source: PlaylistSource;
      readonly playlistId: string;
      readonly playlistName?: string;
    };
