import { Alert } from 'react-native';

/** Changes a track's favorite state and tells the listener when the change did not stick. */
export function setFavoriteWithAlert(
  setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>,
  trackId: string,
  isFavorite: boolean,
): void {
  void setFavorite(trackId, isFavorite).then((updated) => {
    if (!updated) Alert.alert('Favorites', 'Could not update this favorite.');
  });
}
