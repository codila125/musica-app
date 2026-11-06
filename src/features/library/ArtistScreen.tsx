import { type ReactElement, useCallback, useMemo, useState } from 'react';

import { usePlayerControls } from '@/features/player/hooks/use-player';
import type { ArtistDetail } from '@/shared/types/library-browse';

import { type ArtistSection, buildArtistSections } from './artist-sections';
import { fetchArtistDetail } from './browse.service';
import type { BrowseRow } from './browse-rows';
import type { BrowseTarget } from './browse-target';
import { ArtistDetailList } from './components/ArtistDetailList';
import { BrowseScreenFrame } from './components/BrowseScreenFrame';
import { LibraryPlayerBar } from './components/LibraryPlayerBar';
import { ListLoadState } from './components/ListLoadState';
import { useLibraryTrackActions } from './hooks/use-library-track-actions';
import { useLoadedValue, type ValueLoader } from './hooks/use-loaded-value';

const ARTIST_LOAD_ERROR = 'Could not load this artist. Try again.';
const EMPTY_DETAIL: ArtistDetail = { albums: [], tracks: [] };

type ArtistScreenProps = {
  readonly artist: BrowseTarget | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
  readonly onOpenAlbum: (album: BrowseTarget) => void;
};

/** An artist's albums and tracks; playing a track queues all of the artist's tracks. */
export function ArtistScreen({
  artist,
  isFocused = true,
  onBack,
  onOpenAlbum,
}: ArtistScreenProps): ReactElement {
  const source = artist?.source ?? null;
  const artistId = artist?.id ?? null;
  const load = useMemo(
    (): ValueLoader<ArtistDetail> | null =>
      source === null || artistId === null
        ? null
        : (signal) => fetchArtistDetail(source, artistId, signal),
    [artistId, source],
  );
  const detail = useLoadedValue(load, ARTIST_LOAD_ERROR);
  const [expanded, setExpanded] = useState<ReadonlySet<ArtistSection>>(new Set());
  const sections = useMemo(
    () => buildArtistSections(detail.value ?? EMPTY_DETAIL, expanded),
    [detail.value, expanded],
  );
  const trackActions = useLibraryTrackActions(source, isFocused);
  const controls = usePlayerControls(
    (detail.value ?? EMPTY_DETAIL).tracks,
    artist === null ? null : `artist:${artist.source}:${artist.id}`,
    isFocused,
  );
  const handlePressAlbum = useCallback(
    (row: BrowseRow): void => {
      if (source !== null) onOpenAlbum({ source, id: row.id, name: row.title });
    },
    [onOpenAlbum, source],
  );
  const handleShowAll = useCallback(
    (section: ArtistSection): void => setExpanded((previous) => new Set(previous).add(section)),
    [],
  );

  return (
    <BrowseScreenFrame
      title={artist?.name ?? ''}
      unavailableMessage={artist === null ? 'This artist is unavailable.' : null}
      onBack={onBack}
    >
      {(contentPaddingTop) => (
        <>
          <ListLoadState
            isLoading={detail.isLoading}
            error={detail.error}
            contentPaddingTop={contentPaddingTop}
            onRetry={detail.retry}
          >
            <ArtistDetailList
              sections={sections}
              contentPaddingTop={contentPaddingTop}
              onPressAlbum={handlePressAlbum}
              onShowAll={handleShowAll}
              currentTrackId={controls.currentTrack?.id ?? null}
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
