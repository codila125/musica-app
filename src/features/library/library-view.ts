import type { MusicSource } from './library.types';

export const LibraryView = {
  Tracks: 'tracks',
  Albums: 'albums',
  Artists: 'artists',
} as const;

export type LibraryView = (typeof LibraryView)[keyof typeof LibraryView];

export const LIBRARY_VIEW_LABEL: Readonly<Record<LibraryView, string>> = {
  tracks: 'Tracks',
  albums: 'Albums',
  artists: 'Artists',
};

const ALL_VIEWS: readonly LibraryView[] = [
  LibraryView.Tracks,
  LibraryView.Albums,
  LibraryView.Artists,
];

/** Local files carry no album or artist metadata, so only servers can browse by them. */
export function getLibraryViews(source: MusicSource | null): readonly LibraryView[] {
  return source === 'jellyfin' || source === 'subsonic' ? ALL_VIEWS : [];
}

export function resolveLibraryView(view: LibraryView, source: MusicSource | null): LibraryView {
  return getLibraryViews(source).includes(view) ? view : LibraryView.Tracks;
}

export function parseLibraryView(stored: string | null): LibraryView {
  return ALL_VIEWS.find((view) => view === stored) ?? LibraryView.Tracks;
}
