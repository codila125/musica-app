import { showNotice } from '@/shared/overlays/notice.store';

/** Changes a track's favorite state and tells the listener when the change did not stick. */
export function setFavoriteWithNotice(
  setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>,
  trackId: string,
  isFavorite: boolean,
): void {
  void setFavorite(trackId, isFavorite).then((updated) => {
    if (!updated) showNotice({ glyph: 'error', title: 'Couldn’t update your Favorites' });
  });
}
