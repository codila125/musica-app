import type { MusicSource } from '@/features/library/library.types';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { useActiveMusicSource } from './use-active-music-source';
import { useTrackPages } from './use-track-pages';

type UseMusicSource = {
  readonly activeSource: MusicSource | null;
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
};

export function useMusicSource(
  sortSelection?: SortSelection,
  isFocused = true,
  query = '',
): UseMusicSource {
  const { activeSource } = useActiveMusicSource(isFocused);
  const pages = useTrackPages(activeSource, sortSelection, query);

  return { activeSource, ...pages };
}
