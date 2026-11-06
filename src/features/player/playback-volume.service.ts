export type PlaybackVolumeInput = {
  /** The track's loudness normalization gain, when known. */
  readonly gainDb: number | undefined;
  readonly isNormalizing: boolean;
  /** The share of the volume a sleep fade-out leaves, from 1 to 0. */
  readonly fadeFactor: number;
};

/** The native player volume, from 0 to 1. Gains above 0 dB cannot boost past full volume. */
export function playbackVolume({ gainDb, isNormalizing, fadeFactor }: PlaybackVolumeInput): number {
  const normalized = isNormalizing && gainDb !== undefined ? Math.min(1, 10 ** (gainDb / 20)) : 1;
  return normalized * fadeFactor;
}
