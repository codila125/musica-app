import { PixelRatio } from 'react-native';

/** Few sizes on purpose, so covers of nearly the same size share one cached picture. */
const PICTURE_SIZES = [192, 480, 960] as const;
const LARGEST_SIZE = 960;
const SIZE_PARAMETER = /([?&](?:size|fillWidth|fillHeight)=)\d+/g;

/** Asks the server for a cover big enough to fill `pixels`; other addresses stay as they are. */
export function sizedArtworkUrl(artworkUrl: string, pixels: number): string {
  const size = PICTURE_SIZES.find((candidate) => candidate >= pixels) ?? LARGEST_SIZE;
  return artworkUrl.replace(SIZE_PARAMETER, (_match, name: string) => `${name}${size}`);
}

/** The address of a cover shown `size` wide on this screen. */
export function pictureUrlFor(artworkUrl: string, size: number): string {
  return sizedArtworkUrl(artworkUrl, PixelRatio.getPixelSizeForLayoutSize(size));
}
