import type { TrackDownloadActions } from './offline.types';

/** Download actions for a song that is not saved, unless told otherwise. */
export function makeDownloadActions(
  overrides: Partial<TrackDownloadActions> = {},
): TrackDownloadActions {
  return {
    allowRemoveDownload: false,
    isDownloaded: () => false,
    isDownloading: () => false,
    onDownload: () => {},
    onRemoveDownload: () => {},
    ...overrides,
  };
}
