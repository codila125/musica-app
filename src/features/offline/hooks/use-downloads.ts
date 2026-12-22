import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

import {
  downloadTrack,
  getDownloadedTracks,
  removeDownloadedTrack,
  subscribeToDownloadedTracks,
} from '@/lib/track-cache';
import { trackStorageKey } from '@/lib/track-storage-key';
import type { Track } from '@/shared/types/track';

type UseDownloads = {
  readonly downloadedTracks: readonly Track[];
  readonly isDownloaded: (track: Track) => boolean;
  readonly isDownloading: (track: Track) => boolean;
  readonly download: (track: Track) => void;
  readonly remove: (track: Track) => void;
};

function alertDownloadFailure(track: Track, onRetry: () => void): void {
  Alert.alert('Downloads', `Could not download “${track.title}”.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Try again', onPress: onRetry },
  ]);
}

export function useDownloads(): UseDownloads {
  const downloadedTracks = useSyncExternalStore(
    subscribeToDownloadedTracks,
    getDownloadedTracks,
    getDownloadedTracks,
  );
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<readonly string[]>([]);
  const downloadingTrackIdsRef = useRef<Set<string>>(new Set());

  const downloadedTrackIds = useMemo(
    () => new Set(downloadedTracks.map(trackStorageKey)),
    [downloadedTracks],
  );
  const isDownloaded = useCallback(
    (track: Track): boolean => downloadedTrackIds.has(trackStorageKey(track)),
    [downloadedTrackIds],
  );
  const isDownloading = useCallback(
    (track: Track): boolean => downloadingTrackIds.includes(trackStorageKey(track)),
    [downloadingTrackIds],
  );

  const download = useCallback(
    (track: Track): void => {
      const key = trackStorageKey(track);
      if (isDownloaded(track) || downloadingTrackIdsRef.current.has(key)) return;
      downloadingTrackIdsRef.current.add(key);
      setDownloadingTrackIds((current) => [...current, key]);
      void downloadTrack(track)
        .catch((error: unknown) => {
          console.warn(`Failed to download track ${track.id}`, error);
          return null;
        })
        .then((uri) => {
          downloadingTrackIdsRef.current.delete(key);
          setDownloadingTrackIds((current) => current.filter((id) => id !== key));
          if (uri === null) alertDownloadFailure(track, () => download(track));
        });
    },
    [isDownloaded],
  );

  const remove = useCallback((track: Track): void => {
    removeDownloadedTrack(track);
  }, []);

  return { downloadedTracks, isDownloaded, isDownloading, download, remove };
}
