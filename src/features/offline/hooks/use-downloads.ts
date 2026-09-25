import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  downloadTrack,
  getDownloadedTracks,
  removeDownloadedTrack,
  subscribeToDownloadedTracks,
} from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';

type UseDownloads = {
  readonly downloadedTracks: readonly Track[];
  readonly isDownloaded: (track: Track) => boolean;
  readonly isDownloading: (track: Track) => boolean;
  readonly download: (track: Track) => void;
  readonly remove: (track: Track) => void;
};

export function useDownloads(): UseDownloads {
  const [downloadedTracks, setDownloadedTracks] = useState<readonly Track[]>(() =>
    getDownloadedTracks(),
  );
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<readonly string[]>([]);
  const downloadingTrackIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return subscribeToDownloadedTracks(() => setDownloadedTracks(getDownloadedTracks()));
  }, []);

  const downloadedTrackIds = useMemo(
    () => new Set(downloadedTracks.map((track) => track.id)),
    [downloadedTracks],
  );
  const isDownloaded = useCallback(
    (track: Track): boolean => downloadedTrackIds.has(track.id),
    [downloadedTrackIds],
  );
  const isDownloading = useCallback(
    (track: Track): boolean => downloadingTrackIds.includes(track.id),
    [downloadingTrackIds],
  );

  const download = useCallback(
    (track: Track): void => {
      if (isDownloaded(track) || downloadingTrackIdsRef.current.has(track.id)) return;
      downloadingTrackIdsRef.current.add(track.id);
      setDownloadingTrackIds((current) => [...current, track.id]);
      void downloadTrack(track)
        .catch((error: unknown) => {
          console.warn(`Failed to download track ${track.id}`, error);
        })
        .finally(() => {
          downloadingTrackIdsRef.current.delete(track.id);
          setDownloadingTrackIds((current) => current.filter((id) => id !== track.id));
        });
    },
    [isDownloaded],
  );

  const remove = useCallback((track: Track): void => {
    removeDownloadedTrack(track);
  }, []);

  return { downloadedTracks, isDownloaded, isDownloading, download, remove };
}
