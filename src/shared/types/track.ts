/** A playable audio track, resolved from any source (local or remote). */
export type Track = {
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  readonly durationMs: number;
};
