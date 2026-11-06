import type { Href } from 'expo-router';

import type { BrowseTarget } from './browse-target';

/** The Home stack route that opens an album or artist. */
export function browseHref(kind: 'album' | 'artist', target: BrowseTarget): Href {
  // The offline Expo CLI cannot refresh the generated typed-route union.
  return {
    pathname: `/${kind}`,
    params: { source: target.source, id: target.id, name: target.name },
  } as unknown as Href;
}
