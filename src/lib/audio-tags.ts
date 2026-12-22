import { requireOptionalNativeModule } from 'expo';

type AudioTag = {
  readonly title?: string;
  readonly artist?: string;
};

/** What each file says it is, by asset id. */
export type AudioTags = Readonly<Record<string, AudioTag>>;

type AudioTagsModule = {
  readonly getTagsAsync: (ids: readonly string[]) => Promise<AudioTags>;
};

/** Asset ids are addresses that end in the number Android knows the file by. */
function mediaIdOf(assetId: string): string {
  return assetId.slice(assetId.lastIndexOf('/') + 1);
}

/** The titles and artists written in audio files. Files without tags are left out. */
export async function fetchAudioTags(assetIds: readonly string[]): Promise<AudioTags> {
  // Our own module, in `modules/audio-tags`. Only Android has it.
  const audioTags = requireOptionalNativeModule<AudioTagsModule>('AudioTags');
  if (audioTags === null || assetIds.length === 0) return {};
  try {
    const tags = await audioTags.getTagsAsync(assetIds.map(mediaIdOf));
    return Object.fromEntries(
      assetIds.flatMap((id) => {
        const tag = tags[mediaIdOf(id)];
        return tag === undefined ? [] : [[id, tag]];
      }),
    );
  } catch (error) {
    console.warn('Could not read audio tags', error);
    return {};
  }
}
