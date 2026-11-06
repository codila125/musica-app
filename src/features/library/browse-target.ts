import type { RemoteMusicSource } from './remote-connection';

/** An album or artist to open, as carried in route params. */
export type BrowseTarget = {
  readonly source: RemoteMusicSource;
  readonly id: string;
  readonly name: string;
};

export function parseBrowseTarget(params: {
  readonly source?: string;
  readonly id?: string;
  readonly name?: string;
}): BrowseTarget | null {
  const { source, id, name } = params;
  if ((source !== 'jellyfin' && source !== 'subsonic') || !id) return null;
  return { source, id, name: name ?? '' };
}
