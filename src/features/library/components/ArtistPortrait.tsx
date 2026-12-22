import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { artistInitials } from '@/features/library/artist-initials';
import type { BrowseRow } from '@/features/library/browse-rows';
import { Glyph } from '@/shared/components/Glyph';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';

type ArtistPortraitProps = {
  readonly artist: BrowseRow;
  readonly size: number;
};

/** An artist's round picture, or their initials when there is none. */
export function ArtistPortrait({ artist, size }: ArtistPortraitProps): ReactElement {
  const initials = artistInitials(artist.title);
  return (
    <TrackArtwork
      track={artist}
      size={size}
      radius={size / 2}
      fallback={
        <Surface
          material="raised"
          style={[styles.initials, { width: size, height: size, borderRadius: size / 2 }]}
        >
          {initials ? (
            <ThemedText type="name" themeColor="textSecondary" maxFontSizeMultiplier={1.3}>
              {initials}
            </ThemedText>
          ) : (
            <Glyph name="artist" color="textSecondary" />
          )}
        </Surface>
      }
    />
  );
}

const styles = StyleSheet.create({
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
