import { type ReactElement, useMemo } from 'react';

import { TrackList } from '@/features/home/components/TrackList';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import type { Track } from '@/shared/types/track';

import { fetchAlbumTracks } from './browse.service';
import type { BrowseTarget } from './browse-target';
import { BrowseScreenFrame } from './components/BrowseScreenFrame';
import { LibraryPlayerBar } from './components/LibraryPlayerBar';
import { ListLoadState } from './components/ListLoadState';
import { useLibraryTrackActions } from './hooks/use-library-track-actions';
import { type ListLoader, useLoadedList } from './hooks/use-loaded-list';

const ALBUM_LOAD_ERROR = 'Could not load this album. Try again.';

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
    (): ListLoader<Track> | null =>
      source === null || albumId === null
        ? null
        : (signal) => fetchAlbumTracks(source, albumId, signal),
    [albumId, source],
  );
  const tracks = useLoadedList(load, ALBUM_LOAD_ERROR);
  const trackActions = useLibraryTrackActions(source, isFocused);
  const controls = usePlayerControls(
    tracks.items,
    album === null ? null : `album:${album.source}:${album.id}`,
    isFocused,
  );

  return (
    <BrowseScreenFrame
      title={album?.name ?? ''}
      unavailableMessage={album === null ? 'This album is unavailable.' : null}
      onBack={onBack}
    >
      {(contentPaddingTop) => (
        <>
          <ListLoadState
            isLoading={tracks.isLoading}
            error={tracks.error}
            contentPaddingTop={contentPaddingTop}
            onRetry={tracks.retry}
          >
            <TrackList
              tracks={tracks.items}
              currentTrackId={controls.currentTrack?.id ?? null}
              isLoadingMore={false}
              hasMore={false}
              contentPaddingTop={contentPaddingTop}
              onTrackPress={controls.toggleTrack}
              onPlayNext={controls.playTrackNext}
              downloadActions={trackActions.downloadActions}
              getTrackActions={trackActions.getTrackActions}
            />
          </ListLoadState>
          <LibraryPlayerBar controls={controls} trackActions={trackActions} />
        </>
      )}
    </BrowseScreenFrame>
  );
}
