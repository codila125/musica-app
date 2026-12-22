import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { usePicture } from '@/features/library/hooks/use-picture';
import { Picture } from '@/shared/components/Picture';
import { RecordDisc } from '@/shared/components/RecordDisc';
import { Surface } from '@/shared/components/Surface';

const RECORD_SIZE = 214;
const PORTRAIT_SIZE = 152;
const PORTRAIT_FADE_MS = 200;

type ArtistPictureProps = {
  readonly artworkUrl?: string;
  /** Leaves the record's label empty while the portrait is looked up. */
  readonly isLoading: boolean;
};

/** An artist's portrait as the label of a record, or a plain record when there is none. */
export function ArtistPicture({ artworkUrl, isLoading }: ArtistPictureProps): ReactElement {
  const portrait = usePicture(artworkUrl, PORTRAIT_SIZE);
  if (!isLoading && portrait.url === undefined) return <RecordDisc size={RECORD_SIZE} />;
  return (
    <Surface material="disc" style={styles.record}>
      <Picture
        source={portrait.url}
        contentFit="cover"
        transition={PORTRAIT_FADE_MS}
        onError={portrait.onError}
        style={styles.portrait}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  record: {
    width: RECORD_SIZE,
    height: RECORD_SIZE,
    borderRadius: RECORD_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portrait: {
    width: PORTRAIT_SIZE,
    height: PORTRAIT_SIZE,
    borderRadius: PORTRAIT_SIZE / 2,
  },
});
