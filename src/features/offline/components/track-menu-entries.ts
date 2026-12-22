import type { TrackDownloadActions } from '@/features/offline/offline.types';
import type { GlyphName } from '@/shared/materials/glyph-names';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

/** An action a screen adds to a song's menu, such as "Add to Favorites". */
export type TrackMenuAction = {
  readonly id: string;
  readonly title: string;
  readonly glyph: GlyphName;
  readonly onPress: (track: Track) => void;
  /** Marks something already on, such as a song that is a favorite. */
  readonly isSelected?: boolean;
  /** Shown last, in the danger colour. */
  readonly isDestructive?: boolean;
};

/** The playlists a song can be added to. */
export type TrackPlaylistActions = {
  readonly playlists: readonly PlaylistSummary[];
  readonly isLoading: boolean;
  readonly onAddToPlaylist: (playlistId: string, track: Track) => void;
  /** Resolves to whether the playlist was made. "New playlist" is offered only when given. */
  readonly onCreatePlaylist?: (name: string) => Promise<boolean>;
};

/** What the menu of a list's songs is made from. */
export type TrackMenuSources = {
  readonly currentTrackId: string | null;
  readonly onPlayNext?: (track: Track) => void;
  readonly downloadActions?: TrackDownloadActions;
  readonly playlistActions?: TrackPlaylistActions;
  readonly getTrackActions?: (track: Track) => readonly TrackMenuAction[];
};

export type TrackMenuEntry = Omit<TrackMenuAction, 'onPress'> & {
  readonly isBusy?: boolean;
  readonly isDisabled?: boolean;
  /** Either does something and closes the menu, or moves on to the list of playlists. */
  readonly press:
    | { readonly kind: 'run'; readonly run: () => void }
    | { readonly kind: 'playlists' };
};

/** Everything a song's menu offers, in order. Empty when there is nothing to offer. */
export function trackMenuEntries(
  track: Track,
  {
    currentTrackId,
    onPlayNext,
    downloadActions,
    playlistActions,
    getTrackActions,
  }: TrackMenuSources,
): readonly TrackMenuEntry[] {
  const canPlayNext = currentTrackId !== null && currentTrackId !== track.id;
  const actions = (getTrackActions?.(track) ?? []).map(
    ({ onPress, ...action }): TrackMenuEntry => ({ ...action, press: run(() => onPress(track)) }),
  );
  return [
    ...(onPlayNext && canPlayNext
      ? [
          {
            id: 'play-next',
            title: 'Play next',
            glyph: 'playlist-play',
            press: run(() => onPlayNext(track)),
          } as const,
        ]
      : []),
    ...(playlistActions && canAddToPlaylist(playlistActions)
      ? [
          {
            id: 'add-to-playlist',
            title: 'Add to playlist',
            glyph: 'playlist-add',
            press: { kind: 'playlists' },
          } as const,
        ]
      : []),
    ...actions.filter((action) => !action.isDestructive),
    ...(downloadActions ? [downloadEntry(track, downloadActions)] : []),
    ...actions.filter((action) => action.isDestructive),
  ];
}

function run(action: () => void): TrackMenuEntry['press'] {
  return { kind: 'run', run: action };
}

function canAddToPlaylist({
  playlists,
  isLoading,
  onCreatePlaylist,
}: TrackPlaylistActions): boolean {
  return playlists.length > 0 || isLoading || onCreatePlaylist !== undefined;
}

function downloadEntry(track: Track, actions: TrackDownloadActions): TrackMenuEntry {
  const download = run(() => actions.onDownload(track));
  if (actions.isDownloading(track)) {
    return {
      id: 'download',
      title: 'Downloading…',
      glyph: 'download',
      isBusy: true,
      press: download,
    };
  }
  if (!actions.isDownloaded(track)) {
    return { id: 'download', title: 'Download', glyph: 'download', press: download };
  }
  const remove = run(() => actions.onRemoveDownload(track));
  return actions.allowRemoveDownload
    ? { id: 'remove-download', title: 'Remove from downloads', glyph: 'delete', press: remove }
    : {
        id: 'downloaded',
        title: 'Downloaded',
        glyph: 'download-done',
        isDisabled: true,
        press: remove,
      };
}
