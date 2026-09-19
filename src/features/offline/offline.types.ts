import type { Track } from '@/shared/types/track';

export type TrackDownloadActions = {
  readonly allowRemoveDownload: boolean;
  readonly isDownloaded: (track: Track) => boolean;
  readonly isDownloading: (track: Track) => boolean;
  readonly onDownload: (track: Track) => void;
  readonly onRemoveDownload: (track: Track) => void;
};

export type TrackDownloadAction = {
  readonly isDownloaded: boolean;
  readonly isDownloading: boolean;
  readonly onDownload: () => void;
};
