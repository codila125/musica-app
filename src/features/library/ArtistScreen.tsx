import { type ReactElement, useCallback, useMemo, useState } from 'react';

import type { ArtistDetail } from '@/shared/types/library-browse';

import { type ArtistSection, buildArtistSections } from './artist-sections';
import { fetchArtistDetail, fetchArtistsPage } from './browse.service';
import { artistDetails } from './browse-details';
import type { BrowseRow } from './browse-rows';
import type { BrowseTarget } from './browse-target';
import { ArtistDetailList } from './components/ArtistDetailList';
import { ArtistPicture } from './components/ArtistPicture';
import { BrowseHero } from './components/BrowseHero';
import { BrowseScreenFrame } from './components/BrowseScreenFrame';
import { useBrowsePlayer } from './hooks/use-browse-player';
import { useBrowseSummary } from './hooks/use-browse-summary';
import { useLoadedValue, type ValueLoader } from './hooks/use-loaded-value';

const ARTIST_LOAD_ERROR = 'Could not load this artist. Try again.';
const EMPTY_DETAIL: ArtistDetail = { albums: [], tracks: [] };

type ArtistScreenProps = {
  readonly artist: BrowseTarget | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
  readonly onOpenAlbum: (album: BrowseTarget) => void;
};

/** An artist's songs and albums; playing a song queues all of the artist's songs. */
export function ArtistScreen({
  artist,
  isFocused = true,
  onBack,
  onOpenAlbum,
}: ArtistScreenProps): ReactElement {
  const source = artist?.source ?? null;
  const artistId = artist?.id ?? null;
  const artistName = artist?.name ?? '';
  const load = useMemo(
    (): ValueLoader<ArtistDetail> | null =>
      source === null || artistId === null
        ? null
        : (signal) => fetchArtistDetail(source, artistId, signal),
    [artistId, source],
  );
  const loaded = useLoadedValue(load, ARTIST_LOAD_ERROR);
  const listing = useBrowseSummary(artist, fetchArtistsPage);
  const detail = loaded.value ?? EMPTY_DETAIL;
  const [expanded, setExpanded] = useState<ReadonlySet<ArtistSection>>(new Set());
  const sections = useMemo(
    () => buildArtistSections(detail, { artistName, expanded }),
    [artistName, detail, expanded],
  );
  const player = useBrowsePlayer({
    kind: 'artist',
    target: artist,
    tracks: detail.tracks,
    isFocused,
  });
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
      kind="artist"
      name={artistName}
      isAvailable={artist !== null}
      hasFailed={loaded.error !== null}
      player={player}
      isFocused={isFocused}
      onRetry={loaded.retry}
      onBack={onBack}
    >
      <ArtistDetailList
        {...player.rowHandlers}
        sections={sections}
        isLoading={loaded.value === null}
        hero={
          <BrowseHero
            title={artistName}
            details={artistDetails(detail)}
            picture={
              <ArtistPicture
                artworkUrl={listing.summary?.artworkUrl}
                isLoading={listing.isLoading}
              />
            }
            isPlaying={player.isPlayingHere}
            hasSongs={detail.tracks.length > 0}
            onPressPlay={player.togglePlay}
            onPressShuffle={player.playShuffled}
          />
        }
        onPressAlbum={handlePressAlbum}
        onShowAll={handleShowAll}
      />
    </BrowseScreenFrame>
  );
}
