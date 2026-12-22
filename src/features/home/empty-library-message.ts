import { LIBRARY_VIEW_LABEL, type LibraryView } from '@/features/library/library-view';

type EmptyLibraryMessage = { readonly title: string; readonly message: string };

type EmptyLibraryOptions = {
  readonly view: LibraryView;
  /** Everything the source can be searched for; empty when it only has songs. */
  readonly views: readonly LibraryView[];
  readonly isSearching: boolean;
};

/** What Home says when a view has nothing in it, or a search finds nothing. */
export function emptyLibraryMessage({
  view,
  views,
  isSearching,
}: EmptyLibraryOptions): EmptyLibraryMessage {
  const label = LIBRARY_VIEW_LABEL[view];
  const name = label.toLowerCase();
  if (!isSearching) {
    return {
      title: `No ${name} here`,
      message: `${label} will show up here when there are some.`,
    };
  }
  const otherViews = views
    .filter((other) => other !== view)
    .map((other) => LIBRARY_VIEW_LABEL[other])
    .join(' and ');
  return {
    title: `No ${name} found`,
    message: otherViews
      ? `Check the spelling, or look in ${otherViews}.`
      : 'Check the spelling, or try another word.',
  };
}
