import { type ReactElement, useCallback } from 'react';

import { TrackRow } from '@/features/home/components/TrackRow';
import { useTrackActionMenu } from '@/features/offline/components/TrackActionMenu';
import {
  type TrackMenuSources,
  trackMenuEntries,
} from '@/features/offline/components/track-menu-entries';
import type { Track } from '@/shared/types/track';

/** What rows of songs need to play, mark the current song and offer their menu. */
export type TrackRowHandlers = TrackMenuSources & {
  readonly isPlaying: boolean;
  readonly onTrackPress: (track: Track) => void;
  /** Words to pick out in titles and artists. */
  readonly searchQuery?: string;
};

type TrackRows = {
  /** `number` replaces the cover, for the songs of one album. */
  readonly renderTrackRow: (track: Track, number?: number) => ReactElement;
  /** The one menu all the rows share. Render it once, beside the list. */
  readonly menu: ReactElement | null;
};

/** Song rows and their shared menu, for any list that has songs in it. */
export function useTrackRows({
  currentTrackId,
  isPlaying,
  searchQuery,
  onTrackPress,
  onPlayNext,
  downloadActions,
  playlistActions,
  getTrackActions,
}: TrackRowHandlers): TrackRows {
  const { openMenu, menu } = useTrackActionMenu({
    currentTrackId,
    onPlayNext,
    downloadActions,
    playlistActions,
    getTrackActions,
  });
  const renderTrackRow = useCallback(
    (track: Track, number?: number): ReactElement => {
      const isCurrent = track.id === currentTrackId;
      const entries = trackMenuEntries(track, {
        currentTrackId,
        onPlayNext,
        downloadActions,
        playlistActions,
        getTrackActions,
      });
      return (
        <TrackRow
          track={track}
          isCurrent={isCurrent}
          isPlaying={isCurrent && isPlaying}
          number={number}
          searchQuery={searchQuery}
          onPress={onTrackPress}
          onOpenMenu={entries.length > 0 ? openMenu : undefined}
        />
      );
    },
    [
      currentTrackId,
      downloadActions,
      getTrackActions,
      isPlaying,
      onPlayNext,
      onTrackPress,
      openMenu,
      playlistActions,
      searchQuery,
    ],
  );
  return { renderTrackRow, menu };
}
