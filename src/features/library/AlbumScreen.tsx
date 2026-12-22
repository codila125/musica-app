import { type ReactElement, useMemo } from 'react';

import { TrackList } from '@/features/home/components/TrackList';
import { ListMessage } from '@/shared/components/ListMessage';
import { LoadingRows } from '@/shared/components/LoadingRows';
import type { Track } from '@/shared/types/track';

import { fetchAlbumsPage, fetchAlbumTracks } from './browse.service';
import { albumDetails } from './browse-details';
import type { BrowseTarget } from './browse-target';
import { AlbumPicture } from './components/AlbumPicture';
import { BrowseHero } from './components/BrowseHero';
import { BrowseScreenFrame } from './components/BrowseScreenFrame';
import { useArrival } from './hooks/use-arrival';
import { useBrowsePlayer } from './hooks/use-browse-player';
import { useBrowseSummary } from './hooks/use-browse-summary';
import { useLoadedValue, type ValueLoader } from './hooks/use-loaded-value';

const ALBUM_LOAD_ERROR = 'Could not load this album. Try again.';
const NO_TRACKS: readonly Track[] = [];

type AlbumScreenProps = {
  readonly album: BrowseTarget | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
};

/** An album's tracks in disc order; playing one queues the album. */
export function AlbumScreen({ album, isFocused = true, onBack }: AlbumScreenProps): ReactElement {
  const source = album?.source ?? null;
  const albumId = album?.id ?? null;
  const load = useMemo(
    (): ValueLoader<readonly Track[]> | null =>
      source === null || albumId === null
        ? null
        : (signal) => fetchAlbumTracks(source, albumId, signal),
    [albumId, source],
  );
  const loaded = useLoadedValue(load, ALBUM_LOAD_ERROR);
  const { summary } = useBrowseSummary(album, fetchAlbumsPage);
  const tracks = loaded.value ?? NO_TRACKS;
  const isReady = loaded.value !== null;
  const arrival = useArrival(isReady);
  const player = useBrowsePlayer({ kind: 'album', target: album, tracks, isFocused });

  return (
    <BrowseScreenFrame
      kind="album"
      name={album?.name ?? ''}
      isAvailable={album !== null}
      hasFailed={loaded.error !== null}
      player={player}
      isFocused={isFocused}
      onRetry={loaded.retry}
      onBack={onBack}
    >
      <TrackList
        {...player.rowHandlers}
        tracks={tracks}
        isNumbered
        isLoadingMore={false}
        hasMore={false}
        arrival={arrival}
        ListHeaderComponent={
          <BrowseHero
            title={album?.name ?? ''}
            details={albumDetails(tracks, summary)}
            picture={
              <AlbumPicture
                artworkUrl={tracks.find((track) => track.artworkUrl)?.artworkUrl}
                isReady={isReady}
                isPlaying={player.isPlayingHere && isFocused}
                arrival={arrival}
              />
            }
            isPlaying={player.isPlayingHere}
            hasSongs={tracks.length > 0}
            onPressPlay={player.togglePlay}
            onPressShuffle={player.playShuffled}
          />
        }
        ListEmptyComponent={
          isReady ? (
            <ListMessage title="No songs here" message="This album is empty on your server." />
          ) : (
            <LoadingRows />
          )
        }
      />
    </BrowseScreenFrame>
  );
}
